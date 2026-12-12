(function(){
  // replaceChildren() is unavailable on the Chromium 68/69 TV engines.
  if(!Element.prototype.replaceChildren)Object.defineProperty(Element.prototype,'replaceChildren',{configurable:true,writable:true,value:function(){
    var fragment=document.createDocumentFragment();
    for(var i=0;i<arguments.length;i++)fragment.appendChild(arguments[i] instanceof Node?arguments[i]:document.createTextNode(String(arguments[i])));
    while(this.firstChild)this.removeChild(this.firstChild);
    this.appendChild(fragment);
  }});
  // Guard the PIN only when the engine can keep the original PBKDF2 protection.
  document.addEventListener('DOMContentLoaded',function(){
    if(window.crypto&&window.crypto.subtle)return;
    var pin=document.getElementById('pin-manage');
    if(pin){pin.disabled=true;pin.title='PIN setup requires a TV engine with Web Crypto.';}
  });
})();
