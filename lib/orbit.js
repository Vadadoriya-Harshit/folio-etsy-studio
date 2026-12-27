// Smooth periodic camera track. The speed stays positive throughout one turn.
export function track(phase,settings) {
  const theta=phase*2*Math.PI;
  const strength=settings.cinematic ? settings.travel/100 : 0;
  const angle=theta-.38*strength*Math.sin(theta);
  const rise=(1-Math.cos(theta*2))*.5;
  const close=(1-Math.cos(theta))*.5;
  return {
    angle,
    pitch:(settings.elevation+strength*(rise*12-3))*Math.PI/180,
    distance:4.55-strength*(.45+close*.71),
    focus:strength*settings.focus*.01*close,
    zoom:1+strength*.24*close
  };
}
