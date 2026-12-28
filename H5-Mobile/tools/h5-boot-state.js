// H5 tabs can be destroyed along with the renderer. Store only a short-lived
// progress marker for this game. No account, game state or input is saved.
(function(){
 const key='park-h5-start-v3:'+location.pathname;
 const stores=[];
 for(const name of ['sessionStorage','localStorage']){
   try{const store=window[name];store.getItem(key);stores.push(store)}catch{}
 }
 window.parkStartJournal={
   read(){
     let last;
     for(const store of stores)try{
       const data=JSON.parse(store.getItem(key));
       if(data&&(!last||data.t>last.t))last=data
     }catch{}
     return last
   },
   save(data){
     for(const store of stores)try{store.setItem(key,data)}catch{}
   },
   clear(token){
     for(const store of stores)try{
       if(JSON.parse(store.getItem(key))?.id===token)store.removeItem(key)
     }catch{}
   }
 }
})();
