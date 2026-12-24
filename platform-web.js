/* Normal website version: saves in the browser, no ads. Not part of the YouTube package. */
window.PLATFORM=(function(){'use strict';const K='drawborder_web_v1';
// iPhone: play even when the ring/silent switch is off, like a video does.
try{if(navigator.audioSession)navigator.audioSession.type='playback'}catch(e){}

return{name:'web',hasAds:false,
  async load(){try{return localStorage.getItem(K)||''}catch(e){return''}},
  save(s){try{localStorage.setItem(K,s)}catch(e){}},
  firstFrame(){},ready(){},audioOn(){return true},onAudio(){},
  onPause(cb){document.addEventListener('visibilitychange',()=>{if(document.hidden)cb()})},
  onResume(cb){document.addEventListener('visibilitychange',()=>{if(!document.hidden)cb()})},
  score(){},async interstitial(){},async rewarded(){return false}}})();
