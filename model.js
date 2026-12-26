export function day(offset=0,from=new Date()){
 const d=new Date(from);d.setDate(d.getDate()+offset)
 return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
export const statuses=['Pending','In progress','Ready','Delivered','Cancelled']
export const services=['CNC Routing','Laser Cutting','Wood Cutting','Engraving','Metal Cutting','3D Carving']
export const empty=name=>({name,orders:[],customers:[],stock:[],staff:[],expenses:[],payroll:[],services:services.map((name,i)=>({id:i+1,name,rate:500+i*250}))})
export function demo(){
 const d=empty('Artisan Works')
 d.customers=['Ahmed Khan','Studio Forma','Bilal Ahmed','Oak & Co.','Sara Malik','Hassan Ali','Craft House','Zain Designs','Urban Interiors','Al Noor Decor','Ayesha Shah','Fahad Raza'].map((name,i)=>({name,id:i+1}))
 d.stock=['MDF 18mm','Birch plywood','Clear acrylic','Walnut board','Steel sheet','PVC foam'].map((name,i)=>({id:i+1,name,unit:'sheets',qty:[86,32,4,22,8,46][i],min:10,cost:1500+i*500}))
 d.staff=['Usman Ali','Ali Raza','Hamza Noor','Danish Shah'].map((name,i)=>({id:i+1,name,role:['CNC operator','Designer','Carpenter','Laser operator'][i],salary:35000+i*5000}))
 let n=0
 for(let i=89;i>=0;i--){
 const date=day(-i)
 for(let j=0;j<[4,2,5,3,4,6,2,5,4,3][i%10];j++){
 let status=i>12?'Delivered':statuses[(i+j*3)%4]
 const total=(12+(i*13+j*17)%40)*250
 d.orders.unshift({id:1001+n++,date,due:day(3-i),customer:(n*7)%12+1,service:n%6+1,staff:n%4+1,qty:1,rate:total,paid:status==='Delivered'?total:Math.floor(total/2),status,notes:''})
 }
 d.expenses.unshift({id:i+1,date,name:['Sheet supplies','Workshop utilities','Transport','Tooling'][i%4],amount:2000+(i*19%25)*250})
 }
 ;[1,2,3,4,5].forEach((customer,i)=>Object.assign(d.orders[i],{customer,service:customer,status:statuses[[1,2,0,3,1][i]]}))
 return d
}
export const total=o=>Math.round(o.qty*o.rate*100)/100
export const net=p=>Math.round((p.salary+p.bonus-p.deduction)*100)/100
export function available(d,s,skip){
 return +(s.qty-d.orders.reduce((a,o)=>a+(o.id!==skip&&o.material===s.id&&o.status!=='Cancelled'?o.used:0),0)).toFixed(4)
}
