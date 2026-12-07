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

// Store-mode ZIP keeps the downloadable sketch independent of online libraries.
function firmwareZip(files) {
  const encode = new TextEncoder(), parts = [], central = [];
  let offset=0;
  function crc32(data) {
    let sum=0xffffffff;
    for(const b of data) {
      sum ^= b;
      for(let bit=0;bit<8;bit++) sum=(sum>>>1)^((sum&1)?0xedb88320:0);
    }
    return (sum^0xffffffff)>>>0;
  }
  function header(size, fields) {
    const data = new Uint8Array(size), view=new DataView(data.buffer);
    for (const [width,pos,value] of fields) {
      if(width===4) view.setUint32(pos,value,true);
      else view.setUint16(pos,value,true);
    }
    return data;
  }
  for(const [name,content] of files) {
    const n=encode.encode(name), d=encode.encode(content), c=crc32(d);
    const local=header(30,[[4,0,0x04034b50],[2,4,20],[2,12,33],[4,14,c],[4,18,d.length],[4,22,d.length],[2,26,n.length]]);
    const directory=header(46,[[4,0,0x02014b50],[2,4,20],[2,6,20],[2,14,33],[4,16,c],[4,20,d.length],[4,24,d.length],[2,28,n.length],[4,42,offset]]);
    parts.push(local,n,d); central.push(directory,n);
    offset+=local.length+n.length+d.length;
  }
  const size=central.reduce((s,x)=>s+x.length,0);
  const end=header(22,[[4,0,0x06054b50],[2,8,files.length],[2,10,files.length],[4,12,size],[4,16,offset]]);
  return new Blob([...parts,...central,end],{type:"application/zip"});
}
async function firmwareFiles(){
  const names=["Panel.h","Radio.h","StationA.ino","StationB.ino"];
  const templates = await Promise.all(names.map(async n=>{
    const r=await fetch("firmware/"+n+".txt",{credentials:"same-origin"});
    if(!r.ok) throw Error("The sketches could not be downloaded. Try again.");
    return r.text();
  }));
  const radio=loadState(".workshop",{ssid:"",password:""});
  if (!/^Telegraph-[0-9a-f]{8}$/.test(radio.ssid) || !/^[0-9a-f]{24}$/.test(radio.password)) {
    const hex=n=>[...crypto.getRandomValues(new Uint8Array(n))].map(x=>x.toString(16).padStart(2,"0")).join("");
    radio.ssid="Telegraph-"+hex(4); radio.password=hex(12); storeState(".workshop",radio);
  }
  const header=templates[1].replace("TELEGRAPH_NETWORK_PLACEHOLDER",radio.ssid).replace("TELEGRAPH_PASSWORD_PLACEHOLDER",radio.password);
  return ["A","B"].flatMap((station,i)=>{
    const name="Station"+station;
    return [[name+"/"+name+".ino",templates[i+2]],[name+"/Panel.h",templates[0]],[name+"/Radio.h",header]];
  });
}
async function downloadFirmware() {
  const b=$("firmware"); b.disabled=true;
  try {
    const blob=firmwareZip(await firmwareFiles()), url=URL.createObjectURL(blob);
    const a=document.createElement("a"); a.href=url; a.download="Telegraph_Desk_UNO_Sketches.zip";
    document.body.append(a); a.click(); a.remove(); setTimeout(()=>URL.revokeObjectURL(url),60000);
    $("firmwareStatus").textContent="Unzip the download and upload each station’s matching sketch.";
  } catch(e) { $("firmwareStatus").textContent=e.message; }
  finally {b.disabled=false;}
}

"use strict";
startRoom.then(() => {
const model = loadState(".sender", {draft:[], outbox:[], capture:"A"});
let peer = "OFF", localBoard = "", port, reader, writer, closing = false, retryHello;
let listening, sending = false, autoTimer, held = false;
let screenStart = null, screenGap = 0, lastScreenUp = null, lastBoardUp = null, lastInput = null, pointer = null, hasDemo = false;
const save = () => storeState(".sender", model);
const note = text => { $("captureNote").textContent = text; };

function render() {
  const decoded = readMorse(model.draft);
  $("plain").textContent = decoded.text || "Ready for your first tap";
  $("plain").classList.toggle("empty",!model.draft.length);
  $("code").classList.toggle("empty",!model.draft.length);
  $("code").textContent = decoded.code || "Dots and dashes appear here.";
  $("paperTime").textContent = (duration(model.draft)/1000).toFixed(2) + " s";
  instrument.setTape(model.draft);
  $("count").textContent = model.draft.length + " / " + maxMarks + " marks";
  $("send").disabled = !model.draft.length || held;
  $("clear").disabled = !model.draft.length || held;
  $("sample").disabled = (!!model.draft.length && !hasDemo) || held;
  $("origin").value = model.capture;
  $("origin").disabled = !!model.draft.length || held;
  $("history").replaceChildren();
  $("emptyLog").hidden = model.outbox.length > 0;
  for (const item of [...model.outbox].reverse()) {
    const row = node("div", "row"), body = node("div");
    body.append(node("strong", "", readMorse(item.marks).text), node("small", "mono", clock(item.at)));
    const badge = node("span", "status", "Saved to send");
    if (item.ack) { badge.classList.add("received"); badge.textContent = "Receiver confirmed"; }
    else if (item.posted) badge.textContent = "At relay · awaiting receiver";
    else if (item.error) {
      badge.textContent = item.error + " · ";
      const again = node("button", "link", "Retry");
      again.onclick = flush;
      badge.append(again);
    }
    row.append(body, badge);
    $("history").append(row);
  }
}

function watchReceipts() {
  if (listening) return;
  listening = subscribe(pair.receipts, async p => {
    if (p.kind !== "receipt") return;
    const item = model.outbox.find(item => item.id === p.id);
    if (item) { item.ack = true; item.posted = true; save(); render(); }
  }, text => { $("receiptStatus").textContent = text; });
}

async function flush() {
  if (sending) return;
  watchReceipts();
  sending = true;
  try {
    for (const item of model.outbox) {
      if (item.posted) continue;
      item.error = "";
      try {
        await publish(pair.mail, {v:1, kind:"telegram", id:item.id, marks:item.marks});
        item.posted = true;
      } catch(e) {
        item.error = e.message || "Connection failed";
        break;
      } finally { save(); render(); }
    }
  } finally { sending = false; }
}

function sendDraft() {
  clearTimeout(autoTimer);
  if (held || !validMarks(model.draft)) return;
  const message = {id:crypto.randomUUID(), marks:model.draft, at:Math.floor(Date.now()/1000), posted:false, ack:false};
  model.outbox.push(message);
  // Prune confirmed messages only. An offline or unconfirmed telegram remains available.
  if (model.outbox.length > 60) {
    const index = model.outbox.findIndex(item => item.ack);
    if (index >= 0) model.outbox.splice(index, 1);
  }
  model.draft = []; hasDemo = false; lastScreenUp = null; lastInput = null; instrument.stop();
  save();
  note("Telegram sent to the delivery log.");
  render();
  void flush();
}

function scheduleAuto() {
  clearTimeout(autoTimer);
  if ($("auto").checked && model.draft.length && !held) autoTimer = setTimeout(sendDraft, 5000);
}

function addMark(gap, hold, source) {
  if(hasDemo){model.draft=[];hasDemo=false;}
  // A change of input starts a new word in a draft, independent of device clocks.
  if(model.draft.length && lastInput !== source) gap=7*unit;
  const candidate = [...model.draft, [model.draft.length ? gap : 0, hold]];
  if (!validMarks(candidate)) {
    $("auto").checked = false;
    note("This mark exceeds the limit. Send or clear the draft and key again. Each telegram holds up to 120 marks over 3 minutes. A single press can last 30 seconds.");
    render();
    return;
  }
  model.draft = candidate; lastInput=source;
  save();
  note("");
  render();
  scheduleAuto();
}

function showBoard() {
  if (!localBoard) return;
  $("usbState").textContent = "USB connected · Station " + localBoard;
  $("peerState").textContent = model.capture === localBoard
    ? "Recording the key on this UNO."
    : peer === "TIMED" ? "Recording the other UNO over its workshop Wi-Fi link."
    : peer === "LEGACY" ? "The other station needs the new sketch. You can also plug USB into its key board."
    : "Waiting for the other UNO. Power both boards, or plug USB into the board with the key.";
}

function lineReceived(line) {
  let m = /^WT1 READY ([AB])$/.exec(line);
  if (m) { localBoard = m[1]; clearInterval(retryHello); showBoard(); return; }
  m = /^WT1 PEER (TIMED|LEGACY|OFF)$/.exec(line);
  if (m) {
    peer = m[1];
    if (localBoard && model.capture !== localBoard && peer === "OFF" && held) {
      held = false;
      instrument.end();
      $("auto").checked = false;
      note("The local radio link dropped during a press. Check the draft and key that mark again.");
      render();
    }
    showBoard(); return;
  }
  if (!localBoard) return;
  m = /^WT1 (DOWN|GAP) ([AB])$/.exec(line);
  if (m && m[2] === model.capture && (model.capture === localBoard || peer === "TIMED")) {
    clearTimeout(autoTimer);
    if (m[1] === "GAP") {
      $("auto").checked = false;
      $("radioWarning").hidden = false;
    } else {
      if(screenStart!==null) return;
      if(hasDemo){model.draft=[];hasDemo=false;}
      held = true;
      instrument.setTape(model.draft);
      instrument.begin(lastBoardUp===null?0:Math.round(performance.now()-lastBoardUp), false); render();
    }
    return;
  }
  m = /^WT1 MARK ([AB]) (\d{1,10}) (\d{1,10})$/.exec(line);
  if (m && m[1] === model.capture && screenStart===null && (model.capture===localBoard || peer==="TIMED")) {
    held = false; lastBoardUp=performance.now(); instrument.end();
    addMark(Number(m[2]), Number(m[3]), "uno");
  }
}

async function readPort() {
  const decoder = new TextDecoder();
  let remainder = "";
  try {
    while (!closing) {
      const {value, done} = await reader.read();
      if (done) break;
      remainder += decoder.decode(value, {stream:true});
      const lines = remainder.split("\n");
      remainder = lines.pop().slice(-256);
      for (const line of lines) lineReceived(line.trim());
    }
  } catch { if (!closing) note("USB disconnected. The recorded draft is saved on this computer."); }
  finally { await closePort(); }
}

async function closePort() {
  if (closing) return;
  closing = true;
  clearInterval(retryHello);
  clearTimeout(autoTimer);
  try { await reader?.cancel(); } catch {}
  try { reader?.releaseLock(); } catch {}
  try { writer?.releaseLock(); } catch {}
  try { await port?.close(); } catch {}
  port = reader = writer = undefined;
  localBoard = ""; peer = "OFF"; held = false; closing = false;
  $("usb").disabled = false; $("usb").textContent = "Connect UNO";
  $("usbState").textContent = "USB disconnected";
  $("peerState").textContent = "";
  if(screenStart===null) instrument.end();
  render();
}

async function connect() {
  if (port) { await closePort(); return; }
  if (!navigator.serial) { note("Connect a physical UNO in desktop Chrome or Edge. The on-screen key works here."); return; }
  $("usb").disabled = true;
  try {
    port = await navigator.serial.requestPort();
    await port.open({baudRate:115200});
    reader = port.readable.getReader();
    writer = port.writable.getWriter();
    $("usb").textContent = "Disconnect UNO";
    $("usb").disabled = false;
    $("usbState").textContent = "USB open · identifying sketch";
    note("Waiting for the UNO to identify its station.");
    let tries = 0;
    async function identify() {
      try { await writer.write(new Uint8Array([63])); } catch { return; }
      if (++tries === 6 && !localBoard) note("The UNO has not identified itself. Open Set up new boards, upload the matching sketch and reconnect.");
    }
    retryHello = setInterval(identify, 1200);
    void readPort();
    void identify();
  } catch(e) {
    await closePort();
    note(e.name === "NotFoundError" ? "No port selected." : "Could not open USB. Close Arduino’s Serial Monitor and other serial apps, then try again.");
  }
}

$("usb").onclick = connect;
$("send").onclick = sendDraft;
$("auto").onchange = scheduleAuto;
$("origin").onchange = () => { model.capture = $("origin").value; save(); showBoard(); };
$("clear").onclick = () => {
  clearTimeout(autoTimer); model.draft = []; hasDemo=false; lastScreenUp=null;lastInput=null;instrument.stop();
  save(); $("radioWarning").hidden = true; render(); note("");
};
$("sample").onclick = async () => {
  if(hasDemo && instrument.playing){instrument.stop();return;}
  clearTimeout(autoTimer); hasDemo=true; model.draft=encodeText("SOS");
  save(); render(); note("SOS demo. Send it, or press the key to start your own message.");
  await instrument.unlock();
  if(!hasDemo) return;
  instrument.play(model.draft,"SOS demo"); $("sampleLabel").textContent="Stop demo";
};
$("firmware").onclick=downloadFirmware;
$("usb").disabled=false;
function screenDown() {
  if(held || screenStart!==null) return;
  clearTimeout(autoTimer);
  if(hasDemo){model.draft=[];hasDemo=false;instrument.setTape(model.draft);save();}
  const now=performance.now();
  screenGap=lastScreenUp===null?0:Math.max(0,Math.round(now-lastScreenUp));
  screenStart=now; held=true;
  $("paddle").setAttribute("aria-pressed","true");
  instrument.begin(screenGap, true); render();
}
function screenUp(){
  if(screenStart===null)return;
  const now=performance.now(), length=Math.max(1,Math.round(now-screenStart));
  screenStart=null;lastScreenUp=now;held=false;pointer=null;
  $("paddle").setAttribute("aria-pressed","false");
  instrument.end(); addMark(screenGap,length,"screen");
}
const paddle=$("paddle");
paddle.disabled=false;
paddle.onpointerdown=e=>{
  if(e.button!==0 || pointer!==null || held)return;
  e.preventDefault(); pointer=e.pointerId;
  try {paddle.setPointerCapture(pointer);} catch {}
  screenDown();
};
paddle.onpointerup=e=>{if(e.pointerId===pointer)screenUp();};
paddle.onlostpointercapture=e=>{if(e.pointerId===pointer)screenUp();};
paddle.onpointercancel=e=>{if(e.pointerId===pointer)screenUp();};
paddle.oncontextmenu=e=>e.preventDefault();
paddle.onclick=e=>{
  // Switch controls can dispatch a click without any pointer or key events.
  if(e.detail!==0 || held || (lastScreenUp!==null && performance.now()-lastScreenUp<150))return;
  clearTimeout(autoTimer);
  const gap=lastScreenUp===null?0:Math.max(0,Math.round(performance.now()-lastScreenUp));
  lastScreenUp=performance.now(); addMark(gap,unit,"screen");
  void instrument.unlock().then(()=>{if(!held)instrument.play([[0,unit]],"Dot");});
};
function keyboardTarget(e){
  return e.target===paddle || !e.target.closest?.("button,input,select,textarea,a,summary,[contenteditable=true]");
}
document.addEventListener("keydown",e=>{
  if((e.code==="Space" || (e.code==="Enter" && e.target===paddle)) && keyboardTarget(e) && !e.ctrlKey && !e.metaKey && !e.altKey){
    e.preventDefault(); if(!e.repeat && pointer===null)screenDown();
  }
});
document.addEventListener("keyup",e=>{
  if((e.code==="Space" || e.code==="Enter") && screenStart!==null && pointer===null){e.preventDefault();screenUp();}
});
window.addEventListener("blur",screenUp);
document.addEventListener("visibilitychange",()=>{if(document.hidden)screenUp();});
if(!navigator.serial) $("usbState").textContent="USB uses desktop Chrome or Edge. You can use the on-screen key here.";
window.addEventListener("online",()=>{if(model.outbox.some(item=>!item.ack)) void flush();});
render();
if (model.outbox.some(m => !m.ack)) watchReceipts();
if (model.outbox.some(m => !m.posted)) void flush();

}).catch(showProblem);
