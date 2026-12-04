(() => {
  'use strict';
  const jar=window.GiftJar;
  const actions={
    drop:{title:'Dejar caer un regalo',description:'Cae la imagen elegida, gira y rebota dentro del cristal.'},
    rain:{title:'Lluvia de regalos',description:'Ocho regalos seguidos, con choques y pequeñas sorpresas.'},
    fill:{title:'Llenar hasta la boca',description:'Simula caidas hasta alcanzar el borde, sin ordenar los regalos.'},
    overflow:{title:'Probar el rebose',description:'Añade 30 regalos. Si está llena, resbalan hacia afuera y se acumulan en el piso.'}
  };
  const controller=OverlayEffects.createController({
    scene:jar.scene,api:jar,layer:document.getElementById('effectLayer'),message:document.getElementById('eventMessage'),actions,busyClass:'in-action',delayAfter:250,
    messages:{drop:()=> 'Un detalle más para esta Navidad ♡',rain:()=> '¡Qué lluvia de cariño!',fill:()=> 'Llenando hasta el borde',overflow:()=> '¡Está rebosando de cariño!'},
    handlers:{drop:()=>jar.drop(),rain:()=>jar.drop(jar.getSelected(),8),fill:()=>jar.fill(),overflow:()=>jar.drop(jar.getSelected(),30)}
  });
  window.JarInteractions=controller;
  OverlayPanel.mount({
    scene:jar.scene,viewport:jar.viewport,controller,actions,
    title:'Pequeños regalos. Un montón de magia.',eyebrow:'LA BOMBONERA DE NAVIDAD',
    intro:'Sin tapa, con regalos de tamano fijo y rebose que queda en el piso. Iconos de muestra para probar el diseño; sin conexión a TikTok.',
    fields:[{label:'Imagen del regalo · demostración',choices:JarGifts.map(gift=>({value:gift.id,label:gift.label})),getValue:jar.getSelected,onChange:jar.setSelected}],
    runLabel:'Crear este momento →',resetLabel:'Vaciar la bombonera',reset:()=>jar.clear(),size:{width:420,height:680}
  });
  // Demostracion inicial discreta; ?demo=0 abre la bombonera vacia.
  if(!new URLSearchParams(location.search).has('live')&&new URLSearchParams(location.search).get('demo')!=='0')controller.execute('drop').catch(console.error);
})();
