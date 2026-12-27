export function createAudio(){
 let context=null,enabled=true;
 return {setEnabled(v){enabled=v;},start(){try{context ||= new (window.AudioContext||window.webkitAudioContext)();context.resume().catch(()=>{});}catch{}},collect(){if(!context||!enabled)return;const osc=context.createOscillator(),gain=context.createGain(),t=context.currentTime;osc.type='sine';osc.frequency.setValueAtTime(620,t);osc.frequency.exponentialRampToValueAtTime(1040,t+.12);gain.gain.setValueAtTime(.065,t);gain.gain.exponentialRampToValueAtTime(.001,t+.18);osc.connect(gain).connect(context.destination);osc.start(t);osc.stop(t+.19);}};
}
