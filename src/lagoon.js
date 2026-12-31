// Survey coordinates (distance, lateral) remain stable for saves and network
// positions. Each island has a pair of independently surveyed banks. The
// interpolated coordinates below are shared by meshes, maps and vehicle motion.
const {sin,cos,floor,min,max,hypot,atan2}=Math
// West/east shore positions every 720 m, from south to north.
const banks=[
  [[-4600,-4620,-4530,-5070,-5250,-4700,-4140,-4300,-4300],
   [-3520,-3530,-3640,-3970,-3320,-3290,-3450,-3450,-3450]],
  [[-1650,-2180,-2650,-2710,-2330,-1730,-1610,-1060,-470],
   [-560,-1030,-1120,-590,-980,-625,-390,350,760]],
  [[-560,-1030,-1120,-590,-980,-625,-390,350,760],
   [650,1170,630,840,1270,1040,1630,2060,2340]],
  [[650,1170,630,840,1270,1040,1630,2060,2340],
   [1980,2580,2340,2790,3110,2510,2830,3230,3200]],
  [[3520,3520,3620,3480,3880,3630,3750,3830,3820],
   [4540,4560,4390,4430,4590,4720,4420,4750,4750]]
]
function sample(a,d){
  const t=min(8,max(0,d/720)),i=min(7,floor(t)),u=t-i
  const p=a[i],q=a[i+1],v=(q-a[max(0,i-1)])*.5,w=(a[min(8,i+2)]-p)*.5
  return p+u*(v+u*(3*(q-p)-2*v-w+u*(2*(p-q)+v+w)))
}
function edge(i,side,d){
  // Shared banks cut the central landmass into neighbourhoods.
  if(i===2&&side===1)return edge(3,0,d)-142-44*sin(d*.003)
  if(i===1&&side===1)return edge(i+1,0,d)-68-28*sin(d*.003+i)
  const a=banks[i][side],phase=i*4+side*2
  return sample(a,d)+24*sin(.006*d+phase)+9*sin(.012*d+phase*3)
}
function district(d,l){
  const i=max(0,min(4,Math.round(l/1400)+2)),u=l-(i-2)*1400
  if(u>625&&i<4)return edge(i,1,d)+(edge(i+1,0,d)-edge(i,1,d))*(u-625)/150
  if(u< -625&&i>0)return edge(i,0,d)+(edge(i,0,d)-edge(i-1,1,d))*(u+625)/150
  const a=edge(i,0,d),b=edge(i,1,d),t=(u+625)/1250
  const weave=34*sin(d*.004+i*2+u*.003)+12*sin(d*.009-u*.006+i)
  // Keep a full carriageway through compressed parts of a district.
  // Take up the change of block width in the gardens between streets.
  const r=Math.abs(u)
  const lane=Math.sign(u)*(r<48?0:r<173?96:r<330?250:r<490?410:570)
  const delta=u-lane
  const gain=max(0,1-Math.abs(delta)/46)**2
  const slope=(b-a)/1250+(4-8*t)*weave/1250+
    4*t*(1-t)*(.102*cos(d*.004+i*2+u*.003)-.072*cos(d*.009-u*.006+i))
  const offset=delta*gain*max(0,1.18-slope)
  return a+(b-a)*t+4*t*(1-t)*weave+offset
}
function across(d,l){
  const x=district(d,l)
  if(d>=460||Math.abs(l)>=440)return x
  // The starting piazza is level and square before the first sweeping turn.
  const f=max(0,min(1,(d-110)/350)),g=max(0,min(1,(Math.abs(l)-120)/320))
  const weight=(1-f*f*(3-2*f))*(1-g*g*(3-2*g))
  return x+(l+district(0,0)-x)*weight
}
// Bend transverse streets around inlets. The shear is invertible everywhere.
function tide(x){
  const t=min(1,max(0,(-x-2230)/2100)),e=min(1,max(0,(x-2590)/1450))
  const f=max(0,min(1,(Math.abs(x)-115)/330))
  return 1710*t*t*(3-2*t)-820*e*e*(3-2*e)+f*f*(3-2*f)*
    (272*sin(.0024*x)-74*sin(.0059*x)+24*sin(.011*x))
}
const slope=x=>(tide(x+.1)-tide(x-.1))*5
const origin=across(0,0)
export function cityPoint(d,l,h,target){
  const x=across(d,l)-origin
  return target.set(x,3+h,-d-tide(x))
}
export function surveyAt(x,z){
  const d=-z-tide(x)
  let lo=-3500,hi=3500
  for(let i=0;i<23;i++){
    const l=(lo+hi)*.5
    if(across(d,l)<x+origin)lo=l
    else hi=l
  }
  return {d,l:(lo+hi)*.5}
}
export function axes(d,l){
  const x=across(d,l)-origin
  const a=(across(d+.25,l)-across(d-.25,l))*2
  const b=(across(d,l+.1)-across(d,l-.1))*5
  const g=slope(x),north=1+a*g
  const along=hypot(a,north)
  return {a,b,g,along,heading:atan2(a,north),shear:a+g*north}
}
export function bearing(d,l=0){
  const a=(across(d+.25,l)-across(d-.25,l))*2
  return atan2(a,1+a*slope(across(d,l)-origin))
}
// Convert physical forward/right velocity into survey units per second.
export function rates(frame,forward,right){
  const {along,b,shear}=frame
  return {d:(forward-shear*right)/along,l:right*along/b}
}
export function directionAt(d,l,yaw){
  const {along,b,shear}=axes(d,l)
  return atan2(b*sin(yaw),along*along*cos(yaw)+b*shear*sin(yaw))
}

// Uninhabited skerries and the two arms of the southern marina.
// Coordinates here are world metres, independent of the road graph.
export const islets=[
  [-3900,-2110,396,344],[-3570,-1800,110,130],[-2950,-860,188,244],
  [-5300,-3050,142,202],[-2900,-5760,172,102],[-1730,-5620,390,224],
  [-1980,-6040,166,144],[-680,-6490,210,107],[3330,-550,233,180],
  [3220,-4900,134,102],[4280,-5200,410,260],[4810,-4770,154,179]
]
export function rim([x,z,w,h],i){
  const a=i*Math.PI/16,r=1+.19*sin(a*3+x)+.12*cos(5*a+z)+.055*sin(a*9)
  return [x+w*r*cos(a),z+h*r*sin(a)]
}
export const piers=[
  [-360,220,32,444],[-145,284,32,385],[60,243,26,458],
  [249,212,28,380],[423,153,28,354],[-80,510,710,19]
]
