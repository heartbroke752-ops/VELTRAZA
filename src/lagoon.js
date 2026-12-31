// Survey coordinates (distance, lateral) remain stable for saves and network
// positions. Each island has a pair of independently surveyed banks. The
// interpolated coordinates below are shared by meshes, maps and vehicle motion.
const {sin,cos,floor,min,max,hypot,atan2}=Math
// West/east shore positions every 720 m, from south to north.
const banks=[
  [[-5710,-5710,-5710,-5710,-5360,-5010,-4300,-3450,-2890],
   [-4090,-4090,-4090,-4090,-3740,-3380,-2680,-1830,-1270]],
  [[-1970,-2260,-2040,-2040,-2610,-2400,-1340,70,990],
   [-920,-920,-350,-280,-990,-1060,-140,1130,1970]],
  [[-920,-920,-350,-280,-990,-1060,-140,1130,1970],
   [490,990,1900,1830,850,560,1340,2470,3170]],
  [[490,990,1900,1830,850,560,1340,2470,3170],
   [1690,2610,3520,3520,2470,1970,2610,3600,4230]],
  [[2960,3740,4440,4300,3310,2890,3600,4440,5080],
   [4020,4790,5500,5360,4370,3950,4650,5500,6130]]
]
function sample(a,d){
  const t=min(8,max(0,d/720)),i=min(7,floor(t)),u=t-i
  const p=a[i],q=a[i+1],v=(q-a[max(0,i-1)])*.5,w=(a[min(8,i+2)]-p)*.5
  return p+u*(v+u*(3*(q-p)-2*v-w+u*(2*(p-q)+v+w)))
}
function edge(i,side,d){
  // Shared banks cut the central landmass into neighbourhoods.
  if(i===2&&side===1)return edge(3,0,d)-300-60*sin(d*.003)
  if(i===1&&side===1)return edge(i+1,0,d)-44-14*sin(d*.003+i)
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
  // Bend the summit drive and all of its verges together. Fade to
  // zero before each waterfront, preserving the original bridge abutments.
  if(d>3760&&d<5440&&Math.abs(l+2800)<550){
    const u=(l+2800)/550,f=min(1,(d-3760)/180,(5440-d)/180)
    return x+(1-u*u)**2*f*f*(3-2*f)*(21*sin(.016*(d-36))+8*sin(.029*(d-36)))
  }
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
  return target.set(x,3+h+elevation(d,l),-d-tide(x))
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
  [-3715,-5977,620,300],[-2400,-6400,480,230],[-4762,-5709,230,180],[-4000,-1500,180,150],
  [-3000,-700,90,80],[-3600,-2600,130,110],[-1000,-6600,300,120],[400,-6900,260,110],
  [1400,-6800,200,100],[5430,-346,230,200],[5300,-5600,300,220],[3677,-115,200,150],[-2100,-200,120,90]
]
export function rim([x,z,w,h],i){
  const a=i*Math.PI/16,r=1+.19*sin(a*3+x)+.12*cos(5*a+z)+.055*sin(a*9)
  return [x+w*r*cos(a),z+h*r*sin(a)]
}
export const piers=[
  [-360,220,32,444],[-145,284,32,385],[60,243,26,458],
  [249,212,28,380],[423,153,28,354],[-80,510,710,19]
]

// The western approach stays level through town and over the bridge decks.
// A raised cosine gives both ends of each slope a horizontal tangent.
export function elevation(d,l){
  if(l<=-3425||l>=-2230||d<=3700||d>=5440)return 0
  d=contourStation(d,l)
  const ridge=-2800
  const t=(l-ridge)/(l<ridge?ridge+3425:-2230-ridge)
  return 88*sin(Math.PI*(d-3700)/1740)**2*(.5+.5*cos(Math.PI*t))
}
export function hillside(d,l,yaw){
  if(l< -3425||l> -2230||d<3700||d>5440)return [0,0]
  const f=axes(d,l),v=rates(f,cos(yaw),sin(yaw)),r=rates(f,-sin(yaw),cos(yaw))
  const a=elevation(d+.5,l)-elevation(d-.5,l),b=elevation(d,l+.5)-elevation(d,l-.5)
  return [a*v.d+b*v.l,a*r.d+b*r.l]
}

export function contourStation(d,l){
  // Skew the height contours with the boulevard so the climb runs
  // along the road, keeping its cross slope shallow through the bends.
  const rise=min(1,(d-3700)/300,(5440-d)/300)
  const skew=.65+.8*max(0,min(1,(4550-d)/200))
  d+=skew*rise*rise*(3-2*rise)*60*Math.tanh((l+2800)/60)
  return d
}
