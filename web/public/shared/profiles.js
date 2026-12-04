/* Fuente unica de perfiles para todos los overlays. Sin fetch: funciona en file://. */
(() => {
  const imageRoot = new URL('img/', document.currentScript.src);
  const entries = [
    ['jair', 'Jair', 'Jair', '22jair.png'],
    ['justin', 'Justin', 'Justin', 'justin.png'],
    ['enrique', 'Enrique', 'Enrique', 'el-kikerg.png'],
    ['puntito', 'Puntito', 'Puntito', 'puntito.png'],
    ['fer', 'fer_xz', 'Fer', 'fer-xz.png'],
    ['otito', 'OTITO-04', 'Otito', 'otito-04.png'],
    ['astronauta', 'Álvaro', 'Álvaro', 'astronauta.png'],
    ['erick', 'Erick HM', 'Erick', 'erick-hm.png'],
    ['aldair', 'Aldair', 'Aldair', 'aldair.png'],
    ['giovanny', 'GIOVANNY (EXODO)', 'Giovanny', 'giovanny-exodo.png'],
    ['andre', 'Andre', 'Andre', 'andre.png'],
    ['will', 'Will', 'Will', 'will.jpeg'],
  ].map(([id, name, label, file]) =>
    Object.freeze({ id, name, label, file, image: new URL(file, imageRoot).href }),
  );
  const byId = new Map(entries.map((profile) => [profile.id, profile]));
  window.OverlayProfiles = Object.freeze({
    all: Object.freeze(entries),
    place(layout, useLabels = false) {
      return layout.map(([id, x, y]) => {
        const profile = byId.get(id);
        if (!profile) throw new Error(`Perfil desconocido: ${id}`);
        return { ...profile, name: useLabels ? profile.label : profile.name, x, y };
      });
    },
  });
})();
