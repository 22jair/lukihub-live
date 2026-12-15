import test from 'node:test';
import assert from 'node:assert/strict';
import { createGiftNormalizer } from '../src/tiktok/normalize-gift.mjs';

test('Nombres: salta valores vacíos y usa el primer texto válido en ambos normalizadores', () => {
  const cases = [
    { gift: { name: '' }, giftName: 'Doughnut' },
    { extendedGiftInfo: { name: '' }, gift: { name: 'Doughnut' } },
    {
      extendedGiftInfo: { name: '   ' },
      gift: { name: '  ' },
      giftDetails: { giftName: ' Doughnut ' },
    },
    { gift: { name: 42 }, giftName: ' Doughnut ' },
  ];
  for (const incremental of [false, true]) {
    for (const fields of cases) {
      const normalize = createGiftNormalizer({ incremental });
      const gift = normalize({ giftId: 5879, giftType: 2, msgId: 'one', ...fields });
      assert.equal(gift.name, 'Doughnut');
    }
    const normalize = createGiftNormalizer({ incremental });
    assert.equal(
      normalize({ giftId: 5879, giftType: 2, msgId: 'two', giftName: '   ' }).name,
      'Regalo',
    );
  }
});

test('Imagen: conserva el icono del evento moderno y respeta el final de la racha', () => {
  const normalize = createGiftNormalizer();
  const event = {
    giftId: '5655',
    gift: {
      type: 1,
      name: 'Rosa',
      image: {
        urlList: ['invalid', 'https://p19-webcast.tiktokcdn.com/gift/rose.png'],
      },
    },
    groupId: 'group-image',
    repeatCount: 5,
    user: { id: 'sender' },
  };
  assert.equal(normalize({ ...event, repeatEnd: 0 }), null);
  const gift = normalize({ ...event, repeatEnd: 1 });
  assert.equal(gift.imageUrl, 'https://p19-webcast.tiktokcdn.com/gift/rose.png');
  assert.equal(gift.count, 5);
  assert.equal(normalize({ ...event, repeatEnd: 1 }), null);
});

test('Imagen: admite metadatos anteriores y listas del catálogo extendido', () => {
  const imageUrl = 'https://p16-webcast.tiktokcdn.com/gift/heart.png';
  const cases = [
    { gift: { type: 2, image: { urlList: [imageUrl] } } },
    { giftDetails: { giftType: 2, giftName: 'Corazón', giftImage: { url: [imageUrl] } } },
    { giftType: 2, giftPictureUrl: imageUrl },
    { giftType: 2, extendedGiftInfo: { image: { url_list: [imageUrl] } } },
    { giftType: 2, extendedGiftInfo: { image: { urlList: [imageUrl] } } },
    { giftType: 2, giftImage: { url: [imageUrl] } },
  ];

  for (const event of cases) {
    const normalize = createGiftNormalizer();
    const gift = normalize({ giftId: '7', msgId: 'msg-image', ...event });
    assert.equal(gift.imageUrl, imageUrl);
    assert.equal(gift.count, 1);
  }
});

test('Imagen: una URL ausente o inválida no elimina el regalo ni acepta otros protocolos', () => {
  for (const url of [
    undefined,
    '',
    'invalid',
    'javascript:alert(1)',
    'data:image/svg+xml,test',
    'file:///secret.png',
    'http://example.test/gift.png',
    'https://user:pass@example.test/gift.png',
    'https://example.test/' + 'x'.repeat(4096),
  ]) {
    const gift = createGiftNormalizer()({
      giftId: '7',
      giftType: 2,
      msgId: '1',
      repeatCount: 3,
      giftPictureUrl: url,
    });
    assert.equal(gift.count, 3);
    assert.equal(gift.imageUrl, undefined);
  }
});

test('Rachas: no suma cantidades acumuladas y cuenta solo el final', () => {
  const normalize = createGiftNormalizer();
  const gift = {
    giftId: '123',
    gift: {
      type: 1,
      name: 'Rosa',
    },
    groupId: '45',
    user: {
      id: '9',
      displayId: 'jair',
    },
  };
  assert.equal(
    normalize({
      ...gift,
      repeatCount: 1,
      repeatEnd: 0,
    }),
    null,
  );
  assert.equal(
    normalize({
      ...gift,
      repeatCount: 2,
      repeatEnd: 0,
    }),
    null,
  );
  const result = normalize({
    ...gift,
    repeatCount: 3,
    repeatEnd: 1,
  });
  assert.equal(result.count, 3);
  assert.equal(result.user, 'jair');
  assert.equal(
    normalize({
      ...gift,
      repeatCount: 3,
      repeatEnd: 1,
    }),
    null,
  );
});

test('Dos regalos distintos del mismo tipo conservan su identidad', () => {
  const normalize = createGiftNormalizer();
  const gift = {
    giftId: '123',
    gift: { type: 2 },
    repeatCount: 1,
  };
  assert.equal(
    normalize({
      ...gift,
      common: { msgId: '1' },
    }).count,
    1,
  );
  assert.equal(
    normalize({
      ...gift,
      common: { msgId: '2' },
    }).count,
    1,
  );
  assert.equal(
    normalize({
      ...gift,
      common: { msgId: '1' },
    }),
    null,
  );
});

test('Acepta eventos anteriores y rechaza cantidades o identidades invalidas', () => {
  const normalize = createGiftNormalizer();
  const gift = {
    giftId: '123',
    giftType: 1,
    groupId: '44',
    repeatEnd: true,
    repeatCount: 4,
    user: {
      uniqueId: 'jair',
      userId: '10',
    },
  };
  assert.equal(normalize(gift).count, 4);
  for (const repeatCount of [-1, 0, 1.5, Infinity, 10001]) {
    assert.equal(
      normalize({
        ...gift,
        groupId: String(repeatCount),
        repeatCount,
      }),
      null,
    );
  }
  assert.equal(
    normalize({
      giftId: '5',
      giftType: 2,
    }),
    null,
  );
  assert.equal(normalize(null), null);
});

test('La deduplicacion distingue remitentes y libera identidades vencidas', () => {
  let time = 0;
  const normalize = createGiftNormalizer({ now: () => time });
  const gift = {
    giftId: '1',
    giftType: 1,
    repeatEnd: true,
    groupId: '123',
    repeatCount: 1,
  };
  const a = {
      ...gift,
      user: { id: 'a' },
    },
    b = {
      ...gift,
      user: { id: 'b' },
    };
  assert.ok(normalize(a));
  assert.ok(normalize(b));
  assert.equal(normalize(a), null);
  time = 15 * 60 * 1000 + 1;
  assert.ok(normalize(a));
});
