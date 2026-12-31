// Only hosted H5 builds install this adapter.
window.citySaves={
 owner(){
   const uid=window.park233?.getAccount()?.uid;
   return uid==null?'guest':'user:'+uid
 },
 read(owner){return JSON.parse(localStorage.getItem('park:career:v1:'+owner)||'null')},
 write(owner,json){localStorage.setItem('park:career:v1:'+owner,json)},
 readOrders(owner){
   try{
     const raw=localStorage.getItem('park:iap-orders:v1:'+owner);
     const list=raw?JSON.parse(raw):[];
     return Array.isArray(list)?list:[]
   }catch{return []}
 },
 writeOrders(owner,list){
   try{
     localStorage.setItem('park:iap-orders:v1:'+owner,JSON.stringify(Array.isArray(list)?list:[]));
     return true
   }catch{return false}
 }
};
