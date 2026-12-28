// Only hosted H5 builds install this adapter.
window.citySaves={
 owner(){
   const uid=window.park233?.getAccount()?.uid;
   return uid==null?'guest':'user:'+uid
 },
 read(owner){return JSON.parse(localStorage.getItem('park:career:v1:'+owner)||'null')},
 write(owner,json){localStorage.setItem('park:career:v1:'+owner,json)}
};
