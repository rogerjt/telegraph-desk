// Original interactive signal trainer. The exercise contains simulated timings and prompts only.
const classExercise="i8Soi9oT29f7MSFCilUmmmubc1pFGGJ6CkG1NAu846mDnUt8yGrv75io/ALeT4ybCR+LY9hSF9/86KiYu1SCbnlMRkWNYBZgOo+p0pDLn6RgzrNzKZ3KGBaFo/l0GAZrr5mWFv8GKz8+kVoxbhd9DD8qo5Aomu0wBUrkHSRTrcuAw9zR/Cm2Y9nSXfkPuh2hF2ZqZDey1Yexbzs63D0xheG15BlEalGfjSEgYPWrH//0Wy2w4dEbtPQXhQBbHlc0W/nYP8PYMT43355ZK/OctGO641N+p88V1YOn/dxuGyO9+E3edmT2aP9b1namnrS0PIK9eGt9hIJL1UIkz5ThgmeBNzVQHm31iSfHwSSmAIH9XKBsPre2lsKVkBSaVzVcoCBI0rMhzfFTEp2GW9+zlHkIqyncChYL+Vh4Zd7vqooBOCIllJtWEMNxNtmitG901Cn4/hjRXbw3QTJFsv8dpFEumPpR2b47dD3FBwKct6rptIlyvhZD8Oxuwh0t4uMVyP2rJJhCL4ggldIXHRpYSezuWtfpiuvZNwj260+71EYRZZu5dHD3Lffr4sVNPjau4qkJK+ABVnAkSZMetFlCdI3h2xCBcCo7Gz3Qo4c5agywM61Kb/s61eFCQF3J7CodzzCpKFd91axU78CFMlGhZ/NKgAGDF+zbpfijk1y2iJUGS1sHahaXpvwBSWjc1Lqt/JesAKsjAYceCqPpTl0ORDQm3nlz9mESp/PRj9WtavfUv7Wenrg3pbKyr2UrMKxuh+9Csx0rSkLua4B9Bha9sD2wSg4TmZb78UjEAh8XVfpK0eJg4cbqFcDfj1E0Kf1zrayf/JLhI0cQTu/MHPEgytJJ8Jsh/aIkzzRwC09izbYirDkF7IQUT8TIv3swHNqGiiwOtSgJIZKDOOuBg1keLl5Jm8LnNTV+DB1vVfsJzKAll7oxaqpE88JylX7n3tP1C1L89Z0fqV2RhlwHKrFD70TSTW5SqrKu6UJUAShmRZdnWyFO7U7d+TPWM3l63fFI6b3HHYTpb0AXG8JjkNwJuJiespNqyjYDKcMnrKox2GBxOy2rdKhAmUI1Zac0frMv/qfWA+And3Rj5Wq+JVOHbu3YRHGtFVo7PHQgjSf6gwLCa3ObbX4ZIctxRZ+/gD/n/YfkSzYBT724Urdtp5jI4PdZ76wXWPThuqgZkutpuoYAiOyjdbvQnFDToy82C9mVo1AcaOY5bZ/6Re+n3A==";
const studentLab=String.raw`<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>One Tap Apart · Signal lab</title>
<style>
:root{--ink:#112432;--paper:#f7f5ef;--red:#ad411f;--muted:#51636c;--rule:#cecfc7;--accent:#ffaa74}
*{box-sizing:border-box}[hidden]{display:none!important}
body{margin:0;color:var(--ink);background:var(--paper);font:18px/1.48 -apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif;font-variant-numeric:tabular-nums}
main{max-width:1060px;margin:0 auto;padding:clamp(18px,4vw,54px)}
h1,h2{font-family:Georgia,serif;font-weight:400;letter-spacing:-.045em;line-height:1.02;margin:0 0 16px}
h1{font-size:clamp(54px,8vw,96px)}h1 em{color:var(--red)}h2{font-size:clamp(34px,5vw,55px)}
p{margin:0 0 16px;max-width:46em}p small,.mini{font-size:15px;color:var(--muted)}
.tag,figcaption,output,kbd{font:650 14px/1.4 ui-monospace,monospace;letter-spacing:.04em}
.tag{color:var(--red);text-transform:uppercase;letter-spacing:.09em;display:block;margin-bottom:12px}
section{border-top:1px solid var(--rule);padding:32px 0 25px}
header{padding:0 0 14px}.pair{display:grid;grid-template-columns:1fr 1fr;gap:20px;margin:18px 0}
figure{margin:0}figcaption{margin-bottom:7px;display:flex;justify-content:space-between;align-items:center}
figcaption small{color:var(--muted);font:500 14px system-ui}
.card{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));padding:6% 6%;gap:7px 3%;background:linear-gradient(140deg,#192f3f,#0a1823);border-radius:16px}
button{font-family:inherit;font-size:16px;font-weight:650;cursor:pointer;line-height:1.25;border:1px solid #9daeb0;background:#fff;color:var(--ink);border-radius:9px;min-height:45px;padding:11px 16px;touch-action:manipulation}
button:hover{background:#f9e6d9;color:#6a2c1d}
button:focus-visible,summary:focus-visible,input:focus-visible{outline:3px solid #137a96;outline-offset:3px}
.card button,.card span{border:1.6px solid transparent;display:flex;align-items:center;justify-content:flex-start;gap:13%;background:none;width:100%;padding:10% 11%;min-height:0;aspect-ratio:2.43}
.card button:hover,.card button:focus-visible,.card button.chosen{border-color:var(--accent);background:#e2944624}
.card i{display:block;flex:0 0 24%;aspect-ratio:1;background:#324653;border-radius:50%}
.card i.on{background:#ff8257;box-shadow:0 0 10px #ff6e36ba,inset 0 0 2px #fff}
.card .playing{box-shadow:inset 0 0 0 2px white}
.feedback{padding:13px 17px;border-left:4px solid var(--red);background:#ffebdc;color:#663019;border-radius:0 7px 7px 0}
.bar{display:flex;align-items:center;flex-wrap:wrap;gap:9px;margin:14px 0}
strong{font-weight:650}.primary{background:var(--ink);color:white;border-color:var(--ink)}.primary:hover{background:#294c5d;color:white}
.control{border:1px solid #d7ddd9;padding:22px 24px;background:white;border-radius:15px}
.line{display:flex;justify-content:space-between;align-items:center;gap:8px;flex-wrap:wrap}
#pattern,#taps{font:650 clamp(22px,3.5vw,38px)/1.25 ui-monospace,monospace;letter-spacing:.03em}
#words{font-size:1.25em;color:var(--red)}
input[type=range]{width:100%;min-height:36px;accent-color:var(--red)}
code{font-size:.95em;color:var(--red)}
#time{font-size:22px}
#tap{min-height:95px;display:block;width:100%;touch-action:none;user-select:none;-webkit-user-select:none;font-size:22px;color:#fff;background:#112432;border:0;box-shadow:0 6px 0 #04131e}
#tap.down{background:var(--red);transform:translateY(4px);box-shadow:0 2px 0 #5d220d}
#clock{height:9px;background:#e7e4de;border-radius:8px;position:relative;margin:18px 0}
#clock b{position:absolute;left:50%;width:3px;height:19px;top:-5px;background:var(--ink)}
#clock i{display:block;height:100%;width:0;background:#cc5933;border-radius:8px}
summary{cursor:pointer;font-weight:600}details{border-top:1px solid var(--rule);padding:20px 0}details p{margin-top:12px}
svg{display:block;width:100%;height:auto;max-width:640px;margin:auto}#lever{transform-origin:154px 86px;transition:transform .1s}svg.closed #lever{transform:rotate(12.75deg)}
kbd{border:1px solid #ced6d7;border-radius:5px;padding:3px;color:var(--ink);background:white}
@media(max-width:620px){.pair{grid-template-columns:1fr;gap:12px}.card{gap:4px;padding:4%}.card button,.card span{aspect-ratio:2.82}.control{padding:15px}.bar button{flex:1;min-width:76px;padding:11px 8px}body{font-size:17px}}
</style></head>
<body>
<main>
<header><span class="tag">Telegraph lab &nbsp; / &nbsp; Hands-on edition</span><h1>One Tap <em>Apart</em></h1>
<p id="lead"></p></header>
<section><span class="tag">01 &nbsp; / &nbsp; Compare</span><h2 id="question"></h2>
<p>Read each board from left to right, one row at a time. One light means a dot. Three lights together make a dash. Pick the changed tap on the reply.</p>
<div class="pair">
<figure><figcaption>Sent <small>Station A</small></figcaption><div class="card" id="sent"></div></figure>
<figure><figcaption>Reply <small>Station B · Pick one</small></figcaption><div class="card" id="reply"></div></figure>
</div>
<div class="bar"><button id="show">Show the difference</button><button id="clear">Try again</button></div>
<p class="feedback" role="status" id="result" hidden></p>
</section>
<section><span class="tag">02 &nbsp; / &nbsp; Change one thing</span><h2 id="timing"></h2>
<p id="challenge"></p>
<div class="control">
<div class="line"><label for="range" id="which"></label><output id="time" for="range"></output></div>
<input type="range" id="range" min="100" max="900" step="1" value="499">
<div class="line mini"><span>Shorter</span><span id="boundary"></span><span>Longer</span></div>
<div class="bar"><button id="before"></button><button id="after"></button><button class="primary" id="play">Play nine taps</button><button id="stop">Stop</button></div>
<div class="line"><span id="pattern"></span><strong id="words"></strong></div>
<p class="mini" role="status" id="answer"></p>
</div></section>
<section><span class="tag">03 &nbsp; / &nbsp; Send it yourself</span><h2 id="hand"></h2>
<p id="task"></p>
<div class="control">
<svg viewBox="0 0 630 161" id="circuit" role="img" aria-label="Telegraph contact at rest">
<g fill="none" stroke="#183447" stroke-width="4" stroke-linecap="round" stroke-linejoin="round">
<rect x="34" y="40" width="71" height="93" rx="10" fill="#e0efec"/><path d="M105 104H131V86H154V117M154 117H136M154 117H172M339 128V147H13V66H34" stroke="#376385"/>
<path d="M330 128H348" stroke-width="8" stroke="#ba5825"/>
<g id="lever"><path d="M154 86H339" stroke-width="10"/><rect x="291" y="54" width="96" height="28" rx="12" fill="#de6e45"/><circle cx="154" cy="86" r="9" fill="#fff"/></g>
<path d="M408 82H492M480 72L492 82L480 92" stroke="#7a909e" stroke-dasharray="5 6"/>
<circle id="light" cx="548" cy="82" r="29" fill="#e5e8e7"/></g>
<g font-size="17" font-family="sans-serif" fill="#173449" text-anchor="middle"><text x="70" y="70">D2</text><text x="70" y="108">GND</text><text x="297" y="28">Key</text><text x="548" y="139" id="indicator">Open</text></g>
</svg>
<button id="tap" aria-label="Hold to send a tap">Press and hold</button>
<div id="clock"><i id="fill"></i><b></b></div>
<p class="mini">Use the button or focus it and hold <kbd>Space</kbd>. The center tick marks the cutoff. The lab groups your taps in threes.</p>
<div class="line"><span id="taps">Ready</span><output id="elapsed"></output></div>
<p class="mini" id="score" role="status"></p>
<div class="bar"><button id="erase">Undo last tap</button><button id="reset">Start over</button><button id="listen">Play my taps</button></div>
</div></section>
<details><summary>Why does a longer press sound different?</summary><p id="physics"></p></details>
<details><summary>Where are the film, drawings and 3D files?</summary><p>The full project is in the encrypted <strong>OneTapApart.html</strong> file from your teacher. Open that file directly with this class password. You can also choose Lock, select the file under “Add the film”, and unlock again.</p></details>
<p class="mini">This classroom model runs on your device. It uses simulated taps. You can try it without a board, account or microphone.</p>
</main>
<script>
'use strict';
const setup=@@LESSON@@;
const id=k=>document.getElementById(k);
const seq=setup.a,reply=setup.b,limit=setup.ms,slot=seq.findIndex((n,i)=>n!==reply[i]);
const glyph=x=>x>=limit?'—':'•',spoken=x=>x>=limit?'dash':'dot';
const groups=a=>a.map((x,i)=>(i&&i%3===0?' ':'')+glyph(x)).join('');
const morse={'•••':'S','••—':'U','•—•':'R','•——':'W','—••':'D','—•—':'K','——•':'G','———':'O'};
const words=a=>groups(a).split(' ').map(three=>morse[three]||'?').join(' ');
for(const [k,v] of Object.entries(setup.text))id(k).textContent=v;
function drawBoard(name,list){
 const container=id(name);
 list.forEach((duration,i)=>{
  let cell=document.createElement(name==='sent'?'span':'button');
  cell.setAttribute('aria-label','Tap '+(i+1)+', '+spoken(duration));
  if(name==='sent')cell.setAttribute('role','img');else cell.onclick=()=>pick(i);
  for(let n=0;n<3;n++){let dot=document.createElement('i');if(!n||duration>=limit)dot.className='on';cell.append(dot)}
  container.append(cell)
 })
}
drawBoard('sent',seq);drawBoard('reply',reply);
function clear(){id('result').hidden=true;for(let item of id('reply').children)item.classList.remove('chosen')}
function pick(i){
 clear();id('reply').children[i].classList.add('chosen');id('result').hidden=false;
 id('result').textContent=i===slot?'Yes! Tap '+(i+1)+' changed from a '+spoken(seq[i])+' to a '+spoken(reply[i])+'. The message went from '+words(seq)+' to '+words(reply)+'.':'Tap '+(i+1)+' shows a '+spoken(seq[i])+' on both boards. Try another tap.'
}
id('show').onclick=()=>pick(slot);id('clear').onclick=clear;
const test=()=>seq.map((t,i)=>i===slot?+id('range').value:t);
function refresh(){
 stop();
 let input=test(),n=input[slot];
 id('time').textContent=n+' ms';id('words').textContent=words(input);id('pattern').textContent=groups(input);
 id('answer').textContent=(n===limit?'Exactly at the cutoff.':Math.abs(n-limit)+' ms '+(n<limit?'below':'above')+' the cutoff.')+' The receiver reads a '+spoken(n)+'.'
}
id('which').textContent='Length of press '+(slot+1);id('boundary').textContent=limit+' ms';
id('range').oninput=refresh;
for(const [k,n] of [['before',limit-1],['after',limit]]){
 id(k).textContent=n+' ms';id(k).onclick=()=>{id('range').value=n;refresh()}
}
let audio,voice,timers=[],held=null,samples=[],raf=0;
function lamp(on){
 id('circuit').classList.toggle('closed',on);id('light').setAttribute('fill',on?'#ff8654':'#e5e8e7');id('indicator').textContent=on?'Closed':'Open';id('circuit').setAttribute('aria-label',on?'Contact closed':'Contact open');
}
function sound(on){
 if(voice){voice.stop();voice=null}
 lamp(on);if(!on||!audio)return;
 const gain=audio.createGain();gain.gain.setValueAtTime(0,audio.currentTime);gain.gain.linearRampToValueAtTime(.05,audio.currentTime+.008);
 voice=audio.createOscillator();voice.frequency.value=580;voice.connect(gain).connect(audio.destination);voice.start()
}
function enableSound(){try{audio=audio||new AudioContext();audio.resume().catch(()=>{})}catch{}}
function stop(){
 timers.forEach(clearTimeout);timers=[];sound(false);
 for(const c of id('sent').children)c.classList.remove('playing');
 id('play').textContent='Play nine taps';id('pattern').style.color='';
}
function play(a,model=false){
 stop();if(held!==null||!a.length)return;enableSound();let at=0;
 a.forEach((n,i)=>{
  if(i)at+=(i%3?250:750);
  timers.push(setTimeout(()=>{sound(true);if(model){id('play').textContent='Tap '+(i+1)+' of 9';id('pattern').style.color='#ad411f'}},at));
  at+=n;
  timers.push(setTimeout(()=>{sound(false);id('pattern').style.color=''},at));
 });timers.push(setTimeout(stop,at+10))
}
id('play').onclick=()=>play(test(),true);id('stop').onclick=stop;
function showTaps(){
 id('taps').textContent=samples.length?groups(samples):'Ready';
 id('elapsed').textContent=samples.length?samples.at(-1)+' ms · '+spoken(samples.at(-1)):'';
 id('erase').disabled=id('listen').disabled=!samples.length;
 const n=samples.length;
 id('score').textContent=n===9?(words(samples)===words(seq)?'You sent '+words(seq)+'!':('You sent '+words(samples)+'. Press '+(samples.findIndex((t,i)=>spoken(t)!==spoken(seq[i]))+1)+' is the first difference.')):n+' of 9 taps. Aim for '+groups(seq)+'.';
}
function tick(){id('fill').style.width=Math.min(100,(performance.now()-held)/(limit*2)*100)+'%';raf=requestAnimationFrame(tick)}
function start(){
 if(held!==null||samples.length>=9)return;
 stop();enableSound();held=performance.now();id('tap').classList.add('down');sound(true);tick()
}
function end(keep=true){
 if(held===null)return;
 const n=Math.max(1,Math.round(performance.now()-held));held=null;
 if(keep)samples.push(n);
 cancelAnimationFrame(raf);id('tap').classList.remove('down');sound(false);showTaps()
}
const key=id('tap');
key.onpointerdown=e=>{if(!e.isPrimary||e.button!==0)return;key.setPointerCapture(e.pointerId);start()};
key.onpointerup=e=>{if(e.isPrimary)end()};key.onpointercancel=()=>end(false);key.oncontextmenu=e=>e.preventDefault();
key.onkeydown=e=>{if(e.code==='Space'||e.code==='Enter'){e.preventDefault();if(!e.repeat)start()}};
key.onkeyup=e=>{if(e.code==='Space'||e.code==='Enter'){e.preventDefault();end()}};
key.onblur=()=>end(false);
id('erase').onclick=()=>{stop();samples.pop();showTaps()};
id('reset').onclick=()=>{stop();samples=[];id('fill').style.width='0';showTaps()};
id('listen').onclick=()=>play(samples.map(t=>Math.min(t,3000)));
window.addEventListener('pagehide',()=>{end(false);stop()});window.addEventListener('blur',()=>{end(false);stop()});
refresh();showTaps();
</script></body></html>
`;
