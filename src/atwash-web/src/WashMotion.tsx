export default function WashMotion(){
 return <div className="washMotion" aria-hidden="true">
  <svg viewBox="0 0 136 64" fill="none">
   <g className="foam" stroke="#8acedd" strokeWidth="1.8" fill="#e4faff">
    <circle cx="24" cy="38" r="6"/><circle cx="10" cy="48" r="3"/>
    <circle cx="39" cy="22" r="4"/><circle cx="19" cy="13" r="3"/>
   </g>
   <path d="M38 47V34Q38 29 45 28L54 27L64 15Q67 11 73 11H88Q94 11 98 16L108 28L121 31Q129 33 129 42V47Q129 51 122 51H44Q38 51 38 47Z" fill="#7325a0"/>
   <path d="M60 27L69 16H80V27ZM84 16H91L102 27H84Z" fill="#c4eff6"/>
   <path d="M42 35H48M119 36H125M84 33H89" stroke="white" strokeWidth="3" strokeLinecap="round"/>
   {[59,110].map(x=><g key={x} transform={'translate('+x+' 49)'}>
    <circle r="10" fill="#22192d" stroke="white" strokeWidth="2"/>
    <path className="hub" d="M-5 0H5M0 -5V5" stroke="#e6d7ff" strokeWidth="3"/>
   </g>)}
   <path className="shine" d="M111 2L113 10L121 12L113 14L111 22L109 14L101 12L109 10Z" fill="#13a6ba"/>
  </svg>
 </div>
}
