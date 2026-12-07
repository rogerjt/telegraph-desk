"use strict";
const $ = id => document.getElementById(id);
const unit = 250;
const maxMarks = 120;
const maxTime = 180000;
const relay = "https://ntfy.sh";
const symbols = {
  A:".-", B:"-...", C:"-.-.", D:"-..", E:".", F:"..-.", G:"--.", H:"....",
  I:"..", J:".---", K:"-.-", L:".-..", M:"--", N:"-.", O:"---", P:".--.",
  Q:"--.-", R:".-.", S:"...", T:"-", U:"..-", V:"...-", W:".--", X:"-..-",
  Y:"-.--", Z:"--..", 0:"-----", 1:".----", 2:"..---", 3:"...--", 4:"....-",
  5:".....", 6:"-....", 7:"--...", 8:"---..", 9:"----.", ".":".-.-.-",
  ",":"--..--", "?":"..--..", "/":"-..-.", "'":".----.", "-":"-....-"
};
const alphabet = new Map(Object.entries(symbols).map(([letter, code]) => [code, letter]));
const idPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const duration = marks => marks.reduce((total, mark) => total + mark[0] + mark[1], 0);

function validMarks(marks) {
  return Array.isArray(marks) && marks.length > 0 && marks.length <= maxMarks &&
    marks.every((m, i) => Array.isArray(m) && m.length === 2 &&
      Number.isInteger(m[0]) && m[0] >= 0 && m[0] <= maxTime && (i > 0 || m[0] === 0) &&
      Number.isInteger(m[1]) && m[1] > 0 && m[1] <= 30000) && duration(marks) <= maxTime;
}

function readMorse(marks) {
  let code = "";
  for (const [gap, hold] of marks) {
    if (code && gap >= 5 * unit) code += " / ";
    else if (code && gap >= 2 * unit) code += " ";
    code += hold >= 2 * unit ? "-" : ".";
  }
  const decoded = code.split(" / ").map(word =>
    word.split(" ").map(group => alphabet.get(group) || "□").join("")
  ).join(" ");
  return {code, text: code ? decoded : ""};
}

function encodeText(text) {
  const marks = [];
  for (const word of text.trim().toUpperCase().split(/\s+/)) {
    let firstLetter = true;
    for (const letter of word) {
      let gap = marks.length ? (firstLetter ? 7 : 3) * unit : 0;
      for (const symbol of symbols[letter]) {
        marks.push([gap, (symbol === "." ? 1 : 3) * unit]);
        gap = unit;
      }
      firstLetter = false;
    }
  }
  return marks;
}

function node(tag, cls, value) {
  const element = document.createElement(tag);
  if (cls) element.className = cls;
  if (value !== undefined) element.textContent = value;
  return element;
}

function clock(unix) {
  return new Date(unix * 1000).toLocaleTimeString([], {hour:"numeric", minute:"2-digit"});
}

function storeState(name, state) {
  try { localStorage.setItem(pair.mail + name, JSON.stringify(state)); }
  catch { $("storage").hidden = false; }
}

function loadState(name, defaults) {
  try {
    const saved = JSON.parse(localStorage.getItem(pair.mail + name));
    return Object.assign({}, defaults, saved || {});
  } catch { return defaults; }
}

let cryptoKey;
function key() {
  if (!globalThis.crypto?.subtle) throw Error("Open the secure web address for this station.");
  if (!cryptoKey) {
    const raw = Uint8Array.from(pair.key.match(/../g), byte => parseInt(byte, 16));
    cryptoKey = crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt","decrypt"]);
  }
  return cryptoKey;
}

function cipherParams(topic, iv) {
  return {name:"AES-GCM", iv, additionalData:new TextEncoder().encode(topic)};
}

async function seal(topic, packet) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const plain = new TextEncoder().encode(JSON.stringify(packet));
  const encrypted = await crypto.subtle.encrypt(cipherParams(topic, iv), await key(), plain);
  const bytes = new Uint8Array(iv.length + encrypted.byteLength);
  bytes.set(iv);
  bytes.set(new Uint8Array(encrypted), iv.length);
  return "WT1." + btoa(String.fromCharCode(...bytes));
}

async function unseal(topic, body) {
  if (typeof body !== "string" || !body.startsWith("WT1.") || body.length > 4096) return null;
  try {
    const bytes = Uint8Array.from(atob(body.slice(4)), c => c.charCodeAt(0));
    if (bytes.length < 29) return null;
    const plain = await crypto.subtle.decrypt(cipherParams(topic, bytes.slice(0, 12)), await key(), bytes.slice(12));
    const p = JSON.parse(new TextDecoder().decode(plain));
    return p && p.v === 1 && idPattern.test(p.id) ? p : null;
  } catch { return null; }
}

async function publish(topic, packet) {
  const response = await fetch(relay + "/" + topic, {
    method:"POST", body:await seal(topic, packet), credentials:"omit",
    referrerPolicy:"no-referrer", signal:AbortSignal.timeout(15000)
  });
  if (!response.ok) throw Error("Relay returned " + response.status + (response.status === 429 ? " (rate limit)" : ""));
  const result = await response.json();
  if (result.event !== "message" || result.topic !== topic || !result.id) throw Error("The relay did not confirm this transmission.");
}

// Live events normally arrive immediately. A bounded poll also works on networks
// that buffer event streams. An overlapping cursor and message IDs cover reconnects.
function subscribe(topic, receive, report) {
  let cursor = "12h", serial = Promise.resolve(), source, retry, pollTimer, watchdog;
  let closed = false, fallback = false;
  const seenEvents = new Set();
  function accept(event) {
    if (event.event !== "message" || event.topic !== topic || !event.id) return;
    serial = serial.then(async () => {
      if (closed || seenEvents.has(event.id)) return;
      const p = await unseal(topic, event.message);
      if (p) await receive(p, event.time);
      seenEvents.add(event.id);
      if (seenEvents.size > 1200) seenEvents.delete(seenEvents.values().next().value);
      if (Number.isInteger(event.time)) cursor = String(Math.max(Number(cursor) || 0, event.time - 1));
    }).catch(() => report("Could not process a message. Reopen to retry."));
  }
  async function poll() {
    if (closed || !fallback) return;
    try {
      const url = relay + "/" + topic + "/json?poll=1&since=" + cursor;
      const result = await fetch(url, {cache:"no-store", credentials:"omit", signal:AbortSignal.timeout(12000)});
      if (!result.ok) throw Error();
      for (const line of (await result.text()).trim().split("\n")) if (line) accept(JSON.parse(line));
      if (!closed && fallback) report("Listening · checking every 15 seconds");
    } catch {
      if (!closed && fallback) report("Connection interrupted · retrying");
    } finally {
      if (!closed && fallback) pollTimer = setTimeout(poll, 15000);
    }
  }
  function usePolling() {
    if (closed || fallback) return;
    fallback = true;
    clearTimeout(watchdog);
    source?.close();
    report("Checking the connection…");
    poll();
    retry = setTimeout(open, 65000);
  }
  function open() {
    if (closed) return;
    clearTimeout(pollTimer);
    fallback = false;
    try {
      source = new EventSource(relay + "/" + topic + "/sse?since=" + cursor);
      source.onopen = () => { clearTimeout(watchdog); report("Listening live"); };
      source.onmessage = e => { try { accept(JSON.parse(e.data)); } catch {} };
      source.onerror = usePolling;
      watchdog = setTimeout(usePolling, 8500);
    } catch { usePolling(); }
  }
  report("Connecting…");
  open();
  return () => {
    closed = true;
    source?.close();
    clearTimeout(watchdog);
    clearTimeout(retry);
    clearTimeout(pollTimer);
  };
}

"use strict";
let pair, receiverURL;
const isReceiver = document.body.dataset.role === "receiver";
const startRoom = (async () => {
  if (!window.crypto?.subtle) throw new Error("Open this station using its HTTPS web address.");
  const validSeed = value => typeof value === "string" && /^[A-Za-z0-9_-]{43}$/.test(value);
  let seed;
  if (isReceiver) {
    seed = location.hash.slice(1);
    if (!validSeed(seed)) throw new Error("Ask the sender to use Copy receiver link and send you the complete link.");
  } else {
    try { seed = localStorage.getItem("telegraph-desk.station.v1"); } catch {}
    if (!validSeed(seed)) {
      seed = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
        .replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
      try { localStorage.setItem("telegraph-desk.station.v1",seed); }
      catch { $("storage").hidden = false; }
    }
  }
  const bytes = Uint8Array.from(atob(seed.replaceAll("-","+").replaceAll("_","/")+"="), c => c.charCodeAt(0));
  async function derive(purpose) {
    const material = new Uint8Array([...new TextEncoder().encode("telegraph-desk:v1:"+purpose+"|"), ...bytes]);
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", material));
    return [...digest].map(v=>v.toString(16).padStart(2,"0")).join("");
  }
  const [key, messages, receipts] = await Promise.all(["key","messages","receipts"].map(derive));
  pair = {key, mail:"wt-"+messages.slice(0,32), receipts:"wt-"+receipts.slice(0,32)};
  const url = new URL("listen.html", location.href);
  url.search = ""; url.hash = seed;
  receiverURL = url.href;
  if (!isReceiver) {
    $("share").disabled = false;
    $("share").onclick = async () => {
      $("invite").value = receiverURL; $("openReceiver").href = receiverURL;
      $("sharePanel").hidden = false;
      try {
        await navigator.clipboard.writeText(receiverURL);
        $("shareStatus").textContent = "Link copied. Send it to your listener.";
      } catch {
        $("shareStatus").textContent = "Copy this link and send it to your listener.";
        $("invite").focus(); $("invite").select();
      }
    };
    $("shareDone").onclick = () => { $("sharePanel").hidden=true; $("share").focus(); };
    document.addEventListener("keydown", e => {
      if (e.key === "Escape" && !$("sharePanel").hidden) $("shareDone").click();
    });
  }
})();
function showProblem(e) {
  $("problem").textContent = e.message || "The station could not start. Reload to try again.";
  $("problem").hidden = false;
}
startRoom.catch(showProblem);
$("guideJump").onclick=e=>{
  e.preventDefault(); $("guide").open=true;
  $("guide").scrollIntoView({block:"start"}); $("guide").querySelector("summary").focus({preventScroll:true});
};
window.addEventListener("hashchange",()=>{ if (isReceiver) location.reload(); });

"use strict";
const instrument = (() => {
  const canvas=$("trace"), lamp=$("lamp"), sound=$("sound");
  const demo=encodeText("SOS");
  let audio, osc, envelope, volume, muted=false;
  let tape=[], press=null, playing=null, queue=[], frame=0;
  function unlock() {
    const Audio=window.AudioContext||window.webkitAudioContext;
    if (!Audio) return Promise.resolve();
    try {
      if (!audio || audio.state==="closed") {
        audio=new Audio(); osc=audio.createOscillator(); envelope=audio.createGain(); volume=audio.createGain();
        envelope.gain.value=0; volume.gain.value=muted ? 0 : 0.11; osc.frequency.value=640;
        osc.connect(envelope); envelope.connect(volume); volume.connect(audio.destination); osc.start();
      }
      if (audio.state!=="running") return audio.resume().catch(()=>{});
    } catch {}
    return Promise.resolve();
  }
  function silence() {
    if (!audio || !envelope) return;
    const t=audio.currentTime; envelope.gain.cancelScheduledValues(t); envelope.gain.setValueAtTime(0,t);
  }
  function times(marks) {
    let at=0;
    return marks.map(([gap,hold])=>{at+=gap;const start=at;at+=hold;return [start,at];});
  }
  function tooltip(active,text){
    lamp.classList.toggle("on",active);
    const label=$("signalState");
    if(label.textContent!==text) label.textContent=text;
  }
  function stop() {
    queue=[]; playing=null; silence();
    if($("stopSound")) $("stopSound").disabled=true;
    if($("sampleLabel")) $("sampleLabel").textContent="Play SOS demo";
    request();
  }
  function startPlayback(marks, label) {
    const line=times(marks), usingAudio=audio?.state==="running", lead=40;
    const clockStart=performance.now()+lead;
    const audioStart=usingAudio?audio.currentTime+lead/1000:0;
    if(usingAudio){
      silence();
      for(const [a,b] of line) {
        const start=audioStart+a/1000,end=audioStart+b/1000,ramp=Math.min(.004,(b-a)/4000);
        envelope.gain.setValueAtTime(0,start); envelope.gain.linearRampToValueAtTime(1,start+ramp);
        envelope.gain.setValueAtTime(1,end-ramp); envelope.gain.linearRampToValueAtTime(0,end);
      }
    }
    playing={marks,line,clockStart,audioStart,usingAudio,label};
    if($("stopSound")) $("stopSound").disabled=false;
    request();
  }
  function play(marks, label="Playback", append=false){
    if(!marks?.length)return;
    if(append && playing){queue.push([marks,label]);return;}
    stop();startPlayback(marks,label);
  }
  function begin(gap, audible) {
    stop(); press={at:performance.now(),gap};
    if(audible){
      const thisPress=press;
      void unlock().then(()=>{
        if(press!==thisPress || !audio || audio.state!=="running") return;
        silence();envelope.gain.setTargetAtTime(1,audio.currentTime,.004);
      });
    }
    request();
  }
  function end(){press=null;silence();request();}
  function setTape(marks){tape=marks;request();}
  function request(){
    if(!frame) frame=requestAnimationFrame(draw);
  }
  function draw(){
    frame=0;
    const now=performance.now();
    let cursor=null, graph=tape, label=tape.length?"Recorded rhythm":isReceiver?"Waiting for a message":"SOS example",active=false;
    if(playing){
      cursor=(playing.usingAudio && audio?.state==="running")?(audio.currentTime-playing.audioStart)*1000:now-playing.clockStart;
      if(cursor>duration(playing.marks)+85){
        playing=null;
        if(queue.length) startPlayback(...queue.shift());
        else {
          if($("stopSound"))$("stopSound").disabled=true;
          if($("sampleLabel"))$("sampleLabel").textContent="Play SOS demo";
        }
        request();return;
      }
      active=playing.line.some(([a,b])=>cursor>=a&&cursor<b);graph=playing.marks;label=playing.label;
    } else if(press){
      graph=[...tape,[tape.length?press.gap:0,Math.max(1,Math.round(now-press.at))]];
      active=true;label="Recording";cursor=duration(graph);
    } else if(!graph.length && !isReceiver) graph=demo;
    tooltip(active,active?"Key down":playing?"Playing":isReceiver?"Quiet":"Key up");
    $("traceLabel").textContent=label; const total=duration(graph);
    $("traceDuration").textContent=(total/1000).toFixed(2)+" s";
    const rect=canvas.getBoundingClientRect(),w=Math.round(rect.width),h=Math.round(rect.height);
    if(w && h){
      const ratio=Math.min(window.devicePixelRatio||1,2),cw=Math.round(w*ratio),ch=Math.round(h*ratio);
      if(canvas.width!==cw || canvas.height!==ch){canvas.width=cw;canvas.height=ch;}
      const g=canvas.getContext("2d");
      if(g)plot(g,w,h,ratio,graph,total,cursor);
    }
    if(press||playing) request();
  }
  function plot(g,w,h,r,marks,total,cursor){
    g.setTransform(r,0,0,r,0,0);g.clearRect(0,0,w,h);
    const left=8,right=w-8,top=8,bottom=h-20,high=top+(bottom-top)*.22,low=top+(bottom-top)*.74;
    const scale=Math.max(2000,Math.ceil((total+120)/1000)*1000), span=right-left;
    const x=t=>left+span*t/scale;
    g.lineWidth=1;
    for(let i=0;i<=16;i++){
      g.strokeStyle=i%4===0?"#486f5f":"#305847";g.beginPath();g.moveTo(left+span*i/16,top);g.lineTo(left+span*i/16,bottom);g.stroke();
    }
    for(let i=0;i<=4;i++){
      const y=top+(bottom-top)*i/4;g.strokeStyle="#335b4b";g.beginPath();g.moveTo(left,y);g.lineTo(right,y);g.stroke();
    }
    let at=0; const line=[[left,low]];
    for(const [gap,hold] of marks){at+=gap;line.push([x(at),low],[x(at),high]);at+=hold;line.push([x(at),high],[x(at),low]);}
    line.push([right,low]);
    g.beginPath();line.forEach(([a,b],i)=>i?g.lineTo(a,b):g.moveTo(a,b));g.lineTo(right,low);g.closePath();
    g.fillStyle="rgba(142,231,162,.16)";g.fill();
    g.beginPath();line.forEach(([a,b],i)=>i?g.lineTo(a,b):g.moveTo(a,b));g.strokeStyle="#a9efb3";g.lineWidth=2.4;g.lineJoin="round";g.stroke();
    if(cursor!==null&&cursor>=0&&cursor<=scale){
      g.strokeStyle="#fbcb64";g.lineWidth=1.5;g.beginPath();g.moveTo(x(cursor),top);g.lineTo(x(cursor),bottom);g.stroke();
    }
    g.fillStyle="#bed7c6";g.font='12px "IBM Plex Mono", monospace';
    for(let i=0;i<5;i++){
      const t=scale*i/4;g.textAlign=i===0?"left":i===4?"right":"center";
      g.fillText(Number((t/1000).toFixed(2))+" s",left+span*i/4,h-3);
    }
  }
  sound.onclick=()=>{
    muted=!muted;sound.setAttribute("aria-pressed", String(!muted));sound.textContent=muted?"Sound off":"Sound on";
    if(volume)volume.gain.setValueAtTime(muted?0:0.11,audio.currentTime);
    if(!muted)void unlock();
  };
  window.addEventListener("resize",request);
  if(document.fonts?.ready) document.fonts.ready.then(request);
  request();
  return {unlock,setTape,begin,end,play,stop,get playing(){return !!playing;}};
})();

"use strict";
startRoom.then(() => {
const inbox = loadState(".receiver", {items:[], seen:{}, receipts:[]});
let stopListening, posting = false;
const save = () => storeState(".receiver", inbox);

function replayButton(item) {
  const b = node("button", "button secondary", "Replay");
  b.setAttribute("aria-label", "Replay " + readMorse(item.marks).text);
  b.onclick = async () => { await instrument.unlock(); instrument.play(item.marks, "Replay"); };
  return b;
}

function render() {
  const latest = inbox.items[0];
  $("plain").classList.toggle("empty",!latest); $("code").classList.toggle("empty",!latest);
  const marks=latest?latest.marks:[];
  $("count").textContent=marks.length+" marks"; $("paperTime").textContent=(duration(marks)/1000).toFixed(2)+" s";
  instrument.setTape(marks);
  $("replay").replaceChildren();
  $("inbox").replaceChildren();
  if (!latest) {
    $("plain").textContent = "Waiting for a telegram";
    $("code").textContent = "Dots and dashes will appear here.";
    $("receivedAt").textContent = "";
  } else {
    const d = readMorse(latest.marks);
    $("plain").textContent = d.text; $("code").textContent = d.code;
    $("receivedAt").textContent = "Received " + clock(latest.time);
    $("replay").append(replayButton(latest));
  }
  $("older").hidden = inbox.items.length < 2;
  for (const item of inbox.items.slice(1)) {
    const row = node("div","row"), body = node("div");
    const d = readMorse(item.marks);
    body.append(node("strong","",d.text), node("small","mono",d.code + "  ·  " + clock(item.time)));
    row.append(body, replayButton(item)); $("inbox").append(row);
  }
}

async function flushReceipts() {
  if (posting) return;
  posting = true;
  try {
    while (inbox.receipts.length) {
      const id = inbox.receipts[0];
      await publish(pair.receipts, {v:1, kind:"receipt", id});
      inbox.receipts.shift(); save();
    }
  } catch { $("receiptNote").textContent = "Telegram received. Its delivery receipt will retry."; }
  finally {
    posting = false;
    if (!inbox.receipts.length) $("receiptNote").textContent = "";
  }
}

async function receive(p, time) {
  if (p.kind !== "telegram" || !validMarks(p.marks) || !Number.isFinite(time)) return;
  if (Object.hasOwn(inbox.seen, p.id)) { void flushReceipts(); return; }
  const now = Math.floor(Date.now()/1000);
  inbox.seen[p.id] = now;
  for (const [id, seenAt] of Object.entries(inbox.seen)) {
    if (seenAt < now - 2*86400) delete inbox.seen[id];
  }
  const item = {id:p.id, marks:p.marks, time};
  inbox.items.unshift(item);
  inbox.items.sort((a,b) => b.time - a.time);
  inbox.items = inbox.items.slice(0, 30);
  inbox.receipts.push(p.id);
  save(); render(); void flushReceipts();
  // Older items stay in the inbox for manual replay, so opening the receiver
  // after class does not play the entire backlog out loud.
  if (Math.abs(now - time) <= 20) instrument.play(item.marks, "Incoming rhythm", true);
}

$("listen").onclick = async () => {
  if (stopListening) return;
  $("listen").disabled = true;
  // Open the inbox even if the computer has no available audio output.
  void instrument.unlock();
  stopListening = subscribe(pair.mail, receive, text => { $("connection").textContent = text; });
  $("listen").textContent = "Listening for telegrams";
  void flushReceipts();
};
$("stopSound").onclick = instrument.stop;
$("listen").disabled=false;
setInterval(() => { if (stopListening && inbox.receipts.length) void flushReceipts(); }, 30000);
window.addEventListener("online", () => { if (stopListening) void flushReceipts(); });
render();

}).catch(showProblem);
