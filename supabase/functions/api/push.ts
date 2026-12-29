// Notifications push : chiffrement des messages (RFC 8291, aes128gcm), signature VAPID (RFC 8292) et textes des rappels.
// Tout passe par WebCrypto : le même code tourne dans Supabase (Deno) et dans les tests (Node).

const enc = new TextEncoder();
export const b64u = (b: Uint8Array): string => {
  let s = ""; for (const x of b) s += String.fromCharCode(x);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
export const unb64u = (s: string): Uint8Array => {
  const t = atob(String(s).replace(/-/g, "+").replace(/_/g, "/") + "===".slice((String(s).length + 3) % 4));
  const out = new Uint8Array(t.length); for (let i = 0; i < t.length; i++) out[i] = t.charCodeAt(i); return out;
};
const cat = (...parts: Uint8Array[]): Uint8Array => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0;
  for (const p of parts) { out.set(p, o); o += p.length; } return out;
};
async function hmac(key: Uint8Array, data: Uint8Array): Promise<Uint8Array> {
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", k, data));
}

// ---------- Clés VAPID ----------
export type Vapid = { publicKey: string; privateJwk: JsonWebKey };
export async function newVapid(): Promise<Vapid> {
  const kp = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign", "verify"]) as CryptoKeyPair;
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", kp.publicKey));
  const jwk = await crypto.subtle.exportKey("jwk", kp.privateKey);
  return { publicKey: b64u(raw), privateJwk: { kty: jwk.kty, crv: jwk.crv, x: jwk.x, y: jwk.y, d: jwk.d } };
}
async function vapidJwt(endpoint: string, v: Vapid, subject: string): Promise<string> {
  const aud = new URL(endpoint).origin;
  const head = b64u(enc.encode(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const body = b64u(enc.encode(JSON.stringify({ aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: subject })));
  const key = await crypto.subtle.importKey("jwk", { ...v.privateJwk, ext: true }, { name: "ECDSA", namedCurve: "P-256" }, false, ["sign"]);
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, enc.encode(head + "." + body)));
  return head + "." + body + "." + b64u(sig);
}

// ---------- Chiffrement d'un message pour un téléphone (aes128gcm) ----------
export async function encrypt(payload: Uint8Array, p256dh: string, auth: string): Promise<Uint8Array> {
  const uaPublic = unb64u(p256dh), secret = unb64u(auth);
  if (uaPublic.length !== 65 || secret.length < 16) throw new Error("bad_subscription");
  const local = await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, ["deriveBits"]) as CryptoKeyPair;
  const asPublic = new Uint8Array(await crypto.subtle.exportKey("raw", local.publicKey));
  const uaKey = await crypto.subtle.importKey("raw", uaPublic, { name: "ECDH", namedCurve: "P-256" }, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: "ECDH", public: uaKey }, local.privateKey, 256));
  const prkKey = await hmac(secret, shared);
  const ikm = await hmac(prkKey, cat(enc.encode("WebPush: info\0"), uaPublic, asPublic, new Uint8Array([1])));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const prk = await hmac(salt, ikm);
  const cek = (await hmac(prk, cat(enc.encode("Content-Encoding: aes128gcm\0"), new Uint8Array([1])))).slice(0, 16);
  const nonce = (await hmac(prk, cat(enc.encode("Content-Encoding: nonce\0"), new Uint8Array([1])))).slice(0, 12);
  const key = await crypto.subtle.importKey("raw", cek, { name: "AES-GCM" }, false, ["encrypt"]);
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, cat(payload, new Uint8Array([2]))));
  const rs = new Uint8Array([0, 0, 16, 0]); // taille d'enregistrement : 4096
  return cat(salt, rs, new Uint8Array([asPublic.length]), asPublic, ct);
}

export type PushSub = { endpoint: string; p256dh: string; auth: string };
// Envoie un message ; rend le statut HTTP du service de notifications (201 = envoyé, 404/410 = téléphone désabonné).
export async function sendPush(sub: PushSub, message: unknown, v: Vapid, subject: string, ttl = 6 * 3600): Promise<number> {
  const body = await encrypt(enc.encode(JSON.stringify(message)), sub.p256dh, sub.auth);
  const jwt = await vapidJwt(sub.endpoint, v, subject);
  try {
    const r = await fetch(sub.endpoint, {
      method: "POST",
      headers: { "content-encoding": "aes128gcm", "content-type": "application/octet-stream", ttl: String(ttl), urgency: "normal", authorization: "vapid t=" + jwt + ", k=" + v.publicKey },
      body, signal: AbortSignal.timeout(10000),
    });
    await r.body?.cancel();
    return r.status;
  } catch { return 0; }
}

// ---------- Les rappels : quel message, à quel moment ----------
// Un rappel par jour au plus à l'heure choisie, plus « dernier appel » à 21 h quand une série est en danger, et l'avis de fin d'essai.
// Après une absence, les rappels s'espacent (jours 1, 2, 3, 5, 7, 10, 14, 21), puis un dernier message au 30e jour, et on se tait
// (comme Duolingo : « ces rappels n'ont pas l'air de t'aider »). Les messages parlent avec la voix du prof de la langue apprise,
// et, quand l'app les donne, citent un mot déjà appris (« Tu te souviens de « ciao » ? ») ou la prochaine leçon.
export type Rem = { enabled: boolean; hour: number; tz: string; ui: string; course: string; name?: string | null; last_day?: string | null;
  streak: number; paused: boolean; sent_day?: string | null; sent: string; created_at?: string;
  word?: string | null; next?: string | null };  // word : « mot|traduction » déjà appris ; next : titre de la prochaine leçon
export type Plan = { trialing?: boolean; trial_end?: string | null };
export function localNow(tz: string, now = new Date()): { day: string; hour: number; minute: number } {
  let f: Intl.DateTimeFormat;
  try { f = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }); }
  catch { f = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }); }
  const p: Record<string, string> = {}; for (const x of f.formatToParts(now)) p[x.type] = x.value;
  return { day: p.year + "-" + p.month + "-" + p.day, hour: +p.hour % 24, minute: +p.minute };
}
export const daysBetween = (a: string, b: string) => Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 864e5);
const SAVER_HOUR = 21;
const COMEBACK = [5, 7, 10, 14, 21];
export function pick(r: Rem, plan: Plan, now = new Date()): string | null {
  if (!r.enabled) return null;
  const t = localNow(r.tz, now);
  const sent = r.sent_day === t.day ? r.sent.split(",").filter(Boolean) : [];
  if (sent.length >= 2) return null;
  // Fin de l'essai demain : un avis à l'heure choisie (même si l'élève s'est entraîné aujourd'hui).
  if (plan.trialing && plan.trial_end && t.hour === r.hour && !sent.includes("trial")) {
    const end = localNow(r.tz, new Date(plan.trial_end)).day;
    if (daysBetween(t.day, end) === 1) return "trial";
  }
  if (r.last_day === t.day) return null;          // déjà fait aujourd'hui : on ne dérange pas
  const since = r.last_day ? daysBetween(r.last_day, t.day) : (r.created_at ? daysBetween(localNow(r.tz, new Date(r.created_at)).day, t.day) : 1);
  if (r.paused || since < 1) return null;
  const MAIN = ["first", "daily", "streak", "miss", "comeback", "last"];
  if (t.hour === r.hour && !sent.some((k) => MAIN.includes(k))) {
    if (!r.last_day) return since >= 1 && since <= 3 ? "first" : null;
    if (since === 1) return r.streak >= 2 ? "streak" : "daily";
    if (since === 2 || since === 3) return "miss";
    if (COMEBACK.includes(since)) return "comeback";
    if (since === 30) return "last";
    return null;
  }
  if (t.hour === SAVER_HOUR && r.hour !== SAVER_HOUR && since === 1 && r.streak >= 3 && !sent.includes("saver")) return "saver";
  return null;
}

// Noms, profs et salutations, par langue apprise.
const TEACHER: Record<string, string> = { it: "Giulia", es: "Lucía", he: "Noa", fr: "Camille", en: "Olivia", de: "Lena", pt: "Ana" };
const HELLO: Record<string, string> = { it: "Ciao", es: "Hola", he: "Shalom", fr: "Bonjour", en: "Hello", de: "Hallo", pt: "Oi" };
const LANG: Record<string, Record<string, string>> = {
  fr: { it: "italien", es: "espagnol", he: "hébreu", fr: "français", en: "anglais", de: "allemand", pt: "portugais" },
  en: { it: "Italian", es: "Spanish", he: "Hebrew", fr: "French", en: "English", de: "German", pt: "Portuguese" },
  es: { it: "italiano", es: "español", he: "hebreo", fr: "francés", en: "inglés", de: "alemán", pt: "portugués" },
  de: { it: "Italienisch", es: "Spanisch", he: "Hebräisch", fr: "Französisch", en: "Englisch", de: "Deutsch", pt: "Portugiesisch" },
  pt: { it: "italiano", es: "espanhol", he: "hebraico", fr: "francês", en: "inglês", de: "alemão", pt: "português" },
};
type Msg = [string, string];
// {p} prof, {l} langue, {dl} « d'italien » / « de français », {n} jours de série, {d} jours d'absence, {h} salutation, {who} prénom, {hh} heure
const T: Record<string, Record<string, Msg[]>> = {
  fr: {
    first: [["{p} t'attend pour ta première leçon 👋", "5 minutes pour dire tes premiers mots {dl}. On commence ?"], ["Ton aventure {dl} commence ici ✨", "{p} a tout préparé. Il ne manque plus que toi."], ["{h}{who} ! 😊", "Ta première leçon {dl} est prête. Elle prend 5 minutes, promis."]],
    daily: [["{p} a préparé ta leçon ☕", "5 minutes {dl} et ta journée est complète. On y va ?"], ["« {next} » t'attend 📖", "{p} a préparé ta prochaine leçon. 5 minutes et c'est fait."], ["C'est l'heure de ton {l} 🌟", "Une petite leçon maintenant, et c'est bouclé pour aujourd'hui."], ["Tu te souviens de « {w} » ? 🤔", "Ça veut dire « {wt} ». {p} a d'autres mots pour toi aujourd'hui."], ["{h}{who} ! 👋", "{p} t'attend pour une leçon express. 5 minutes, pas plus."], ["Ta pause {l} ☕", "Le temps d'un café, une leçon avec {p}. Tu vas voir, ça passe vite."]],
    streak: [["Ta série de {n} jours 🔥", "Elle compte sur toi aujourd'hui. Une leçon suffit pour la garder."], ["{n} jours de suite, quelle régularité ! 🔥", "{p} est fière de toi. On continue aujourd'hui ?"], ["{n} jours d'affilée, bravo ! 🔥", "Ne la laisse pas filer : 5 minutes et ta série continue."], ["{p} garde ta série au chaud 🔥", "{n} jours ! Une petite leçon aujourd'hui pour passer à {n1}."]],
    saver: [["Dernier appel pour ta série 🚨", "Plus que quelques heures pour sauver tes {n} jours. {p} croise les doigts 🤞"], ["{p} garde un œil sur ta série 👀", "Il reste un peu de temps aujourd'hui : une leçon et tes {n} jours sont sauvés."], ["Ta série tient à un fil 🔥", "Une seule leçon avant minuit, et tes {n} jours sont sauvés."]],
    miss: [["{p} se demande où tu es 👀", "Ça fait {d} jours… Une leçon de 5 minutes pour reprendre ?"], ["{p} t'a gardé un café ☕", "Il refroidit un peu, mais il t'attend. 5 minutes {dl} ?"], ["Ton {l} s'ennuie de toi 🥺", "Reviens faire un tour : même 5 minutes, ça compte."], ["« {w} », ça te dit encore quelque chose ? 😉", "C'est « {wt} ». Une petite leçon pour rafraîchir le reste ?"], ["On reprend ? 💪", "{d} jours sans {l}. Le plus dur, c'est d'ouvrir l'app."]],
    comeback: [["Tu nous manques ! 💛", "{p} a gardé ta place. Une leçon toute douce pour revenir ?"], ["« {next} » t'attend toujours 📖", "On reprend là où tu en étais, tout en douceur."], ["Petit coucou de {p} 👋", "Pas besoin de tout reprendre : une leçon courte et on repart."], ["Un petit mot de {p} 💌", "Pas de pression : quand tu veux, ta leçon t'attend. Même 5 minutes, ça compte."], ["{h}{who} ! 🌱", "Ton {l} n'attend que toi. On redémarre en douceur ?"], ["Tu te souviens de « {w} » ? 🌱", "« {wt} » ! Tu n'as pas tout oublié, promis. Une leçon pour le prouver ?"]],
    last: [["On fait une pause dans les rappels 💤", "Ils n'ont pas l'air de t'aider, alors on arrête. {p} t'attend quand tu veux."]],
    trial: [["Ton essai Premium se termine demain", "Rien à faire pour continuer. Tu peux aussi annuler depuis ton profil, en deux touches."]],
    test: [["Les rappels sont activés 🔔", "{p} te fera signe chaque jour à {hh} h, avec le sourire."]],
  },
  en: {
    first: [["{p} is waiting for your first lesson 👋", "5 minutes to say your first words in {l}. Ready?"], ["Your {l} adventure starts here ✨", "{p} has everything ready. All that's missing is you."], ["{h}{who}! 😊", "Your first {l} lesson is ready. It only takes 5 minutes, promise."]],
    daily: [["{p} made you a lesson ☕", "5 minutes of {l} and your day is complete. Shall we?"], ["“{next}” is waiting for you 📖", "{p} prepared your next lesson. 5 minutes and it's done."], ["Time for your {l} 🌟", "One quick lesson now, and today is done."], ["Remember “{w}”? 🤔", "It means “{wt}”. {p} has more words for you today."], ["{h}{who}! 👋", "{p} has a quick lesson for you. 5 minutes, tops."], ["Your {l} break ☕", "Just long enough for a coffee: one lesson with {p}. It'll fly by."]],
    streak: [["Your {n}-day streak 🔥", "It's counting on you today. One lesson keeps it alive."], ["{n} days straight, so consistent! 🔥", "{p} is proud of you. Keep it going today?"], ["{n} days in a row, nice! 🔥", "Don't let it slip: 5 minutes and your streak lives on."], ["{p} is keeping your streak warm 🔥", "{n} days! One little lesson today to make it {n1}."]],
    saver: [["Last call for your streak 🚨", "Just a few hours left to save your {n} days. {p} has her fingers crossed 🤞"], ["{p} is keeping an eye on your streak 👀", "There's still time today: one lesson and your {n} days are safe."], ["Your streak is hanging by a thread 🔥", "One lesson before midnight and your {n} days are safe."]],
    miss: [["{p} is wondering where you are 👀", "It's been {d} days… A 5-minute lesson to get back on track?"], ["{p} saved you a coffee ☕", "It's getting a bit cold, but it's still waiting. 5 minutes of {l}?"], ["Your {l} misses you 🥺", "Come back for a bit: even 5 minutes counts."], ["“{w}”… ring a bell? 😉", "It means “{wt}”. A quick lesson to refresh the rest?"], ["Ready to pick it up? 💪", "{d} days without {l}. The hardest part is opening the app."]],
    comeback: [["We miss you! 💛", "{p} saved your spot. How about a gentle lesson to come back?"], ["“{next}” is still waiting 📖", "Pick up right where you left off, nice and easy."], ["A little hello from {p} 👋", "No need to start over: one short lesson and you're back."], ["A little note from {p} 💌", "No pressure: whenever you're ready, your lesson is here. Even 5 minutes counts."], ["{h}{who}! 🌱", "Your {l} is waiting for you. Let's restart gently?"], ["Remember “{w}”? 🌱", "“{wt}”! You haven't forgotten everything, promise. One lesson to prove it?"]],
    last: [["Let's pause the reminders 💤", "They don't seem to be helping, so we'll stop. {p} will be here whenever you're ready."]],
    trial: [["Your Premium trial ends tomorrow", "Nothing to do to keep going. You can also cancel from your profile in two taps."]],
    test: [["Reminders are on 🔔", "{p} will check in every day at {hh}:00, with a smile."]],
  },
  es: {
    first: [["{p} te espera para tu primera lección 👋", "5 minutos para decir tus primeras palabras en {l}. ¿Empezamos?"], ["Tu aventura en {l} empieza aquí ✨", "{p} lo tiene todo listo. Solo faltas tú."], ["{h}{who}! 😊", "Tu primera lección de {l} está lista. Son 5 minutos, prometido."]],
    daily: [["{p} te ha preparado una lección ☕", "5 minutos de {l} y tu día está completo. ¿Vamos?"], ["«{next}» te espera 📖", "{p} te ha preparado la próxima lección. 5 minutos y listo."], ["Es la hora de tu {l} 🌟", "Una lección cortita ahora y listo por hoy."], ["¿Te acuerdas de «{w}»? 🤔", "Significa «{wt}». {p} tiene más palabras para ti hoy."], ["{h}{who}! 👋", "{p} te espera para una lección exprés. 5 minutos, no más."], ["Tu pausa de {l} ☕", "Lo que dura un café: una lección con {p}. Se pasa volando."]],
    streak: [["Tu racha de {n} días 🔥", "Hoy cuenta contigo. Una lección basta para mantenerla."], ["¡{n} días seguidos, qué constancia! 🔥", "{p} está orgullosa de ti. ¿Seguimos hoy?"], ["¡{n} días seguidos, genial! 🔥", "No la dejes escapar: 5 minutos y tu racha sigue."], ["{p} te guarda la racha 🔥", "¡{n} días! Una lección hoy para llegar a {n1}."]],
    saver: [["Última llamada para tu racha 🚨", "Quedan pocas horas para salvar tus {n} días. {p} cruza los dedos 🤞"], ["{p} vigila tu racha 👀", "Aún queda tiempo hoy: una lección y tus {n} días están a salvo."], ["Tu racha pende de un hilo 🔥", "Una sola lección antes de medianoche y tus {n} días están a salvo."]],
    miss: [["{p} se pregunta dónde estás 👀", "Ya son {d} días… ¿Una lección de 5 minutos para retomar?"], ["{p} te ha guardado un café ☕", "Se está enfriando un poco, pero te espera. ¿5 minutos de {l}?"], ["Tu {l} te echa de menos 🥺", "Vuelve un ratito: incluso 5 minutos cuentan."], ["«{w}»… ¿te suena? 😉", "Significa «{wt}». ¿Una lección cortita para refrescar el resto?"], ["¿Retomamos? 💪", "{d} días sin {l}. Lo más difícil es abrir la app."]],
    comeback: [["¡Te echamos de menos! 💛", "{p} te ha guardado el sitio. ¿Una lección suave para volver?"], ["«{next}» sigue esperándote 📖", "Retoma donde lo dejaste, con calma."], ["Un saludito de {p} 👋", "No hace falta empezar de cero: una lección corta y seguimos."], ["Una notita de {p} 💌", "Sin presión: cuando quieras, tu lección te espera. Incluso 5 minutos cuentan."], ["{h}{who}! 🌱", "Tu {l} te espera. ¿Volvemos poco a poco?"], ["¿Te acuerdas de «{w}»? 🌱", "¡«{wt}»! No lo has olvidado todo, prometido. ¿Una lección para demostrarlo?"]],
    last: [["Hacemos una pausa en los recordatorios 💤", "No parecen ayudarte, así que paramos. {p} te espera cuando quieras."]],
    trial: [["Tu prueba Premium termina mañana", "No tienes que hacer nada para seguir. También puedes cancelar desde tu perfil en dos toques."]],
    test: [["Recordatorios activados 🔔", "{p} te avisará cada día a las {hh}:00, con una sonrisa."]],
  },
  de: {
    first: [["{p} wartet auf deine erste Lektion 👋", "5 Minuten für deine ersten Wörter auf {l}. Los geht's?"], ["Dein {l}-Abenteuer beginnt hier ✨", "{p} hat alles vorbereitet. Jetzt fehlst nur noch du."], ["{h}{who}! 😊", "Deine erste {l}-Lektion ist bereit. Sie dauert nur 5 Minuten, versprochen."]],
    daily: [["{p} hat dir eine Lektion vorbereitet ☕", "5 Minuten {l}, und dein Tag ist komplett. Legen wir los?"], ["„{next}“ wartet auf dich 📖", "{p} hat deine nächste Lektion vorbereitet. 5 Minuten, und sie ist geschafft."], ["Zeit für dein {l} 🌟", "Eine kurze Lektion jetzt, und für heute ist alles erledigt."], ["Erinnerst du dich an „{w}“? 🤔", "Das heißt „{wt}“. {p} hat heute noch mehr Wörter für dich."], ["{h}{who}! 👋", "{p} hat eine kurze Lektion für dich. Höchstens 5 Minuten."], ["Deine {l}-Pause ☕", "So lange wie ein Kaffee: eine Lektion mit {p}. Die Zeit vergeht wie im Flug."]],
    streak: [["Deine Serie von {n} Tagen 🔥", "Heute zählt sie auf dich. Eine Lektion reicht, um sie zu halten."], ["{n} Tage am Stück, wie regelmäßig! 🔥", "{p} ist stolz auf dich. Machen wir heute weiter?"], ["{n} Tage am Stück, super! 🔥", "Lass sie nicht entwischen: 5 Minuten, und deine Serie geht weiter."], ["{p} hält deine Serie warm 🔥", "{n} Tage! Heute eine kleine Lektion, und es werden {n1}."]],
    saver: [["Letzter Aufruf für deine Serie 🚨", "Nur noch ein paar Stunden, um deine {n} Tage zu retten. {p} drückt dir die Daumen 🤞"], ["{p} behält deine Serie im Auge 👀", "Heute bleibt noch Zeit: eine Lektion, und deine {n} Tage sind sicher."], ["Deine Serie hängt am seidenen Faden 🔥", "Eine einzige Lektion vor Mitternacht, und deine {n} Tage sind gerettet."]],
    miss: [["{p} fragt sich, wo du bist 👀", "Schon {d} Tage… Eine 5-Minuten-Lektion zum Wiedereinstieg?"], ["{p} hat dir einen Kaffee aufgehoben ☕", "Er wird langsam kalt, aber er wartet noch. 5 Minuten {l}?"], ["Dein {l} vermisst dich 🥺", "Komm kurz vorbei: Auch 5 Minuten zählen."], ["„{w}“ – klingelt da was? 😉", "Das heißt „{wt}“. Eine kurze Lektion, um den Rest aufzufrischen?"], ["Weitermachen? 💪", "{d} Tage ohne {l}. Das Schwierigste ist, die App zu öffnen."]],
    comeback: [["Wir vermissen dich! 💛", "{p} hat dir deinen Platz freigehalten. Wie wär's mit einer sanften Lektion zum Wiedereinstieg?"], ["„{next}“ wartet immer noch 📖", "Mach ganz entspannt dort weiter, wo du aufgehört hast."], ["Ein kleiner Gruß von {p} 👋", "Du musst nicht von vorn anfangen: eine kurze Lektion, und es geht weiter."], ["Eine kleine Nachricht von {p} 💌", "Kein Druck: Wann immer du willst, wartet deine Lektion. Auch 5 Minuten zählen."], ["{h}{who}! 🌱", "Dein {l} wartet auf dich. Fangen wir ganz entspannt wieder an?"], ["Erinnerst du dich an „{w}“? 🌱", "„{wt}“! Du hast nicht alles vergessen, versprochen. Eine Lektion, um es zu beweisen?"]],
    last: [["Wir pausieren die Erinnerungen 💤", "Sie scheinen dir nicht zu helfen, also hören wir auf. {p} ist da, wann immer du willst."]],
    trial: [["Dein Premium-Test endet morgen", "Du musst nichts tun, um weiterzumachen. Kündigen kannst du auch in deinem Profil, mit zwei Fingertipps."]],
    test: [["Erinnerungen sind aktiviert 🔔", "{p} meldet sich jeden Tag um {hh}:00 Uhr, mit einem Lächeln."]],
  },
  pt: {
    first: [["{p} está esperando você para a primeira lição 👋", "5 minutos para dizer suas primeiras palavras em {l}. Vamos começar?"], ["Sua aventura em {l} começa aqui ✨", "{p} já preparou tudo. Só falta você."], ["{h}{who}! 😊", "Sua primeira lição de {l} está pronta. São só 5 minutos, prometo."]],
    daily: [["{p} preparou uma lição para você ☕", "5 minutos de {l} e o seu dia está completo. Bora?"], ["“{next}” está esperando você 📖", "{p} preparou sua próxima lição. 5 minutos e pronto."], ["Hora do seu {l} 🌟", "Uma lição rapidinha agora e pronto por hoje."], ["Lembra de “{w}”? 🤔", "Quer dizer “{wt}”. {p} tem mais palavras para você hoje."], ["{h}{who}! 👋", "{p} tem uma lição rápida para você. 5 minutos, no máximo."], ["Sua pausa de {l} ☕", "O tempo de um cafezinho: uma lição com {p}. Passa voando."]],
    streak: [["Sua sequência de {n} dias 🔥", "Hoje ela conta com você. Uma lição basta para mantê-la."], ["{n} dias seguidos, que constância! 🔥", "{p} está orgulhosa de você. Vamos continuar hoje?"], ["{n} dias seguidos, que demais! 🔥", "Não deixe escapar: 5 minutos e sua sequência continua."], ["{p} está guardando sua sequência 🔥", "{n} dias! Uma lição hoje para chegar a {n1}."]],
    saver: [["Última chamada para sua sequência 🚨", "Faltam poucas horas para salvar seus {n} dias. {p} está torcendo 🤞"], ["{p} está de olho na sua sequência 👀", "Ainda dá tempo hoje: uma lição e seus {n} dias estão salvos."], ["Sua sequência está por um fio 🔥", "Uma lição antes da meia-noite e seus {n} dias estão salvos."]],
    miss: [["{p} está se perguntando onde você está 👀", "Já são {d} dias… Uma lição de 5 minutos para retomar?"], ["{p} guardou um cafezinho para você ☕", "Está esfriando um pouco, mas ainda espera por você. 5 minutos de {l}?"], ["Seu {l} está com saudade 🥺", "Volte um pouquinho: até 5 minutos contam."], ["“{w}”… lembra? 😉", "Quer dizer “{wt}”. Uma lição rapidinha para refrescar o resto?"], ["Vamos retomar? 💪", "{d} dias sem {l}. O mais difícil é abrir o app."]],
    comeback: [["Que saudade! 💛", "{p} guardou o seu lugar. Que tal uma lição tranquila para voltar?"], ["“{next}” ainda está esperando 📖", "Continue de onde parou, com calma."], ["Um oi da {p} 👋", "Não precisa começar do zero: uma lição curta e você está de volta."], ["Um recadinho da {p} 💌", "Sem pressão: quando quiser, sua lição está aqui. Até 5 minutos contam."], ["{h}{who}! 🌱", "Seu {l} está esperando você. Vamos voltar devagarinho?"], ["Lembra de “{w}”? 🌱", "“{wt}”! Você não esqueceu tudo, prometo. Uma lição para provar?"]],
    last: [["Vamos dar uma pausa nos lembretes 💤", "Eles não parecem ajudar, então vamos parar. {p} vai estar aqui quando você quiser."]],
    trial: [["Seu teste Premium termina amanhã", "Você não precisa fazer nada para continuar. Também pode cancelar no seu perfil, com dois toques."]],
    test: [["Lembretes ativados 🔔", "{p} vai avisar você todo dia às {hh}h, com um sorriso."]],
  },
};
export function message(kind: string, r: Rem, opts: { variant?: number; since?: number } = {}): { title: string; body: string } {
  const ui = T[r.ui] ? r.ui : "fr", c = TEACHER[r.course] ? r.course : "it";
  const [w, wt] = String(r.word || "").split("|"), next = String(r.next || "").trim();
  const usable = (m: Msg) => (!/\{w\}|\{wt\}/.test(m.join(" ")) || (!!w && !!wt)) && (!/\{next\}/.test(m.join(" ")) || !!next);
  const list = (T[ui][kind] || T[ui].daily).filter(usable);
  const [a, b] = list[(opts.variant ?? 0) % list.length];
  const l = LANG[ui][c], first = String(r.name || "").trim().split(/\s+/)[0] || "";
  const t = localNow(r.tz);
  const since = opts.since ?? (r.last_day ? Math.max(1, daysBetween(r.last_day, t.day)) : 1);
  const hello = (c === "es" || ui === "es" ? "¡" : "") + HELLO[c];
  const fill = (s: string) => s
    .replace(/\{p\}/g, TEACHER[c]).replace(/\{dl\}/g, (/^[aeiouéèhê]/i.test(l) ? "d'" : "de ") + l).replace(/\{l\}/g, l)
    .replace(/\{n1\}/g, String((r.streak || 0) + 1)).replace(/\{n\}/g, String(r.streak || 0)).replace(/\{d\}/g, String(since))
    .replace(/\{wt\}/g, wt || "").replace(/\{w\}/g, w || "").replace(/\{next\}/g, next)
    .replace(/\{hh\}/g, String(r.hour)).replace(/\{h\}/g, hello).replace(/\{who\}/g, first ? " " + first : "")
    .replace(/\s+([!?])/g, ui === "fr" ? " $1" : "$1");
  return { title: fill(a), body: fill(b) };
}

// Applications mobiles : les rappels sont programmés sur le téléphone (notifications locales), sans passer par le serveur
// à l'heure dite. Le téléphone demande ici les rappels des prochains jours, en supposant que l'élève ne s'entraîne pas
// d'ici là ; dès qu'il s'entraîne, l'app reprogramme tout (les rappels du jour disparaissent).
//   d : jour (0 = aujourd'hui), hour : heure locale, kind : type de rappel (mêmes règles que pick).
export function upcoming(r: Rem, days = 31, now = new Date()): { d: number; hour: number; kind: string; title: string; body: string }[] {
  const t = localNow(r.tz, now), out: { d: number; hour: number; kind: string; title: string; body: string }[] = [];
  const add = (day: string, n: number) => new Date(Date.parse(day + "T12:00:00Z") + n * 864e5).toISOString().slice(0, 10);
  if (r.paused) return out;
  for (let d = 0; d < days; d++) {
    const day = add(t.day, d);
    if (r.last_day && day <= r.last_day) continue;           // déjà fait ce jour-là
    const since = r.last_day ? daysBetween(r.last_day, day) : d + 1;
    let kind: string | null = null;
    if (!r.last_day) kind = since <= 3 ? "first" : null;
    else if (since === 1) kind = r.streak >= 2 ? "streak" : "daily";
    else if (since === 2 || since === 3) kind = "miss";
    else if (COMEBACK.includes(since)) kind = "comeback";
    else if (since === 30) kind = "last";
    if (kind) out.push({ d, hour: r.hour, kind, ...message(kind, r, { variant: d, since }) });
    if (r.last_day && since === 1 && r.streak >= 3 && r.hour !== SAVER_HOUR) out.push({ d, hour: SAVER_HOUR, kind: "saver", ...message("saver", r, { variant: d, since }) });
  }
  return out;
}
