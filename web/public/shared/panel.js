(() => {
  'use strict';
  function mount({
    scene,
    viewport,
    profiles = [],
    requiresParticipant = false,
    fields = [],
    controller,
    actions,
    title,
    eyebrow,
    intro,
    resetLabel,
    reset,
    size,
    runLabel = 'Ejecutar acción →',
  }) {
    const params = new URLSearchParams(location.search);
    if (params.get('preview') === '1' && !params.has('live') && !params.has('overlay')) {
      // The same-origin React preview uses the scene's local simulation controller.
      window.OverlayPreviewControls = Object.freeze({
        get actions() {
          return requiresParticipant && profiles.length === 0
            ? []
            : Object.entries(actions).map(([id, action]) => ({
                id,
                label: action.title,
              }));
        },
        get participants() {
          return profiles.map((profile) => profile.label || profile.name);
        },
        fields,
        run: controller.execute,
        reset: () => {
          if (!controller.busy) reset();
        },
        resetLabel,
        subscribe: controller.subscribe,
      });
      return null;
    }

    if (params.get('panel') !== '1' || params.get('overlay') === '1') return null;
    document.body.classList.add('overlay-panel-mode');
    document.body.style.setProperty('--scene-width', `${size.width}px`);
    document.body.style.setProperty('--scene-height', `${size.height}px`);
    const stage = document.createElement('div');
    stage.className = 'overlay-viewport';
    scene.before(stage);
    stage.append(scene);
    viewport.mount(stage);
    const panel = document.createElement('aside');
    panel.className = 'overlay-panel';
    // Estructura comun; los textos del overlay se asignan con textContent.
    panel.innerHTML = `<a class="panel-back" href="/">← La colección</a><span class="panel-eyebrow"></span><h1></h1><p class="panel-intro"></p><label for="participant">¿Quién participa?</label><select id="participant"></select><fieldset><legend>Su momento en el live</legend><div class="panel-actions"></div></fieldset><button class="panel-run" type="button"></button><p class="panel-note">Prueba local · Sin audio · Sin conexión a TikTok</p><button class="panel-reset" type="button"></button><a class="panel-clean" href="index.html">Abrir overlay limpio ↗</a><span class="panel-size"></span>`;
    document.body.append(panel);
    panel.querySelector('.panel-eyebrow').textContent = eyebrow;
    panel.querySelector('h1').textContent = title;
    panel.querySelector('.panel-intro').textContent = intro;
    panel.querySelector('.panel-size').textContent =
      `Resolución personalizada en LIVE Studio\n` +
      `Estándar: W ${size.width} × H ${size.height} px\n` +
      `Mayor nitidez (2×): W ${size.width * 2} × H ${size.height * 2} px\n\n` +
      `Usa 2× para mayor nitidez. Después ajusta el tamaño en la escena conservando las proporciones.\n` +
      `Fondo transparente`;
    const select = panel.querySelector('select');
    select.hidden = profiles.length === 0;
    panel.querySelector('label').hidden = profiles.length === 0;
    profiles.forEach((profile, index) =>
      select.add(new Option(profile.label || profile.name, index)),
    );
    const fieldInputs = fields.map((field, index) => {
      const label = document.createElement('label');
      label.className = 'panel-field';
      const input = document.createElement(field.choices ? 'select' : 'input');
      if (field.choices)
        field.choices.forEach((choice) =>
          input.add(new Option(choice.label, choice.value)),
        );
      else {
        input.type = 'text';
        input.maxLength = field.maxLength || 80;
      }
      input.id = `panel-field-${index}`;
      label.htmlFor = input.id;
      label.textContent = field.label;
      input.value = field.getValue();
      input.oninput = () => field.onChange(input.value);
      input.onchange = input.oninput;
      label.append(input);
      panel.querySelector('fieldset').before(label);
      return { input, field };
    });
    const actionList = panel.querySelector('.panel-actions');
    let selected = Object.keys(actions)[0];
    Object.entries(actions).forEach(([key, action], index) => {
      const label = document.createElement('label');
      label.className = 'panel-choice';
      const radio = document.createElement('input');
      radio.type = 'radio';
      radio.name = 'overlayAction';
      radio.value = key;
      radio.checked = index === 0;
      radio.onchange = () => {
        if (radio.checked) selected = key;
      };
      const text = document.createElement('span'),
        strong = document.createElement('strong'),
        detail = document.createElement('small');
      strong.textContent = action.title;
      detail.textContent = action.description;
      text.append(strong, detail);
      label.append(radio, text);
      actionList.append(label);
    });
    const run = panel.querySelector('.panel-run'),
      resetButton = panel.querySelector('.panel-reset');
    resetButton.textContent = resetLabel;
    controller.subscribe((busy) => {
      run.disabled = resetButton.disabled = select.disabled = busy;
      run.textContent = busy ? 'Reproduciendo efecto…' : runLabel;
      panel.querySelector('fieldset').disabled = busy;
      fieldInputs.forEach(({ input }) => {
        input.disabled = busy;
      });
    });
    const error = document.createElement('p');
    error.className = 'panel-error';
    error.setAttribute('role', 'status');
    panel.append(error);
    run.onclick = async () => {
      error.textContent = '';
      try {
        await controller.execute(selected, profiles.length ? Number(select.value) : 0);
      } catch (cause) {
        console.error(cause);
        error.textContent = 'No se pudo terminar el efecto. Vuelve a intentarlo.';
      }
    };
    resetButton.onclick = () => {
      if (!controller.busy) {
        reset();
        fieldInputs.forEach(({ input, field }) => {
          input.value = field.getValue();
        });
      }
    };
    return panel;
  }
  window.OverlayPanel = Object.freeze({ mount });
})();
