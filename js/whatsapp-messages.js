/* ==========================================================================
   Se Vira — Mensagens oficiais do WhatsApp
   Copy centralizada com a voz da marca, emojis e formatação nativa do WhatsApp.
   ========================================================================== */

(function () {
  'use strict';

  const SV = (window.SV = window.SV || {});

  const BRAND_LINE = '*Encontre sua estampa. Faça do seu jeito.*';

  function clean(value) {
    return String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
  }

  function joinLines(lines) {
    return lines
      .filter(function (line) {
        return line !== null && line !== undefined;
      })
      .join('\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function generic() {
    return joinLines([
      'Olá! 👋 Aqui é a *Se Vira*.',
      '',
      'Me diz como posso ajudar:',
      '• Quero comprar uma estampa do site',
      '• Quero personalizar uma peça do meu jeito',
      '• Tenho uma dúvida sobre pedido, tamanho ou entrega',
      '',
      'Se já viu uma estampa, me manda o *nome* ou *código* dela que eu agilizo. 🧡',
      '',
      BRAND_LINE
    ]);
  }

  function product(data) {
    const d = data || {};
    const qty = Math.max(1, Math.floor(Number(d.qty) || 1));
    const lines = [
      'Olá, Se Vira! 👋 Quero pedir *só esta estampa*:',
      '',
      '*Estampa:* ' + (clean(d.name) || 'Estampa do catálogo'),
      '*Categoria:* ' + (clean(d.category) || '—'),
      '*Código:* ' + (clean(d.code) || '—'),
      '*Cor:* ' + (clean(d.color) || '—')
    ];
    if (clean(d.size)) lines.push('*Tamanho:* ' + clean(d.size));
    lines.push('*Quantidade:* ' + qty + (qty === 1 ? ' peça' : ' peças'));
    if (clean(d.link)) lines.push('*Link:* ' + clean(d.link));
    lines.push('', 'Pode me confirmar valor, frete e prazo? 🧡');
    return joinLines(lines);
  }

  function custom(data) {
    const d = data || {};
    return joinLines([
      'Olá, Se Vira! 🎨 Quero personalizar uma peça:',
      '',
      '*Cor:* ' + (clean(d.color) || '—'),
      '*Arquivo da foto:* ' + (clean(d.photoName) || 'minha foto'),
      '',
      'Vou enviar aqui na conversa:',
      '1. O *layout* da estampa',
      '2. A *foto original*',
      '',
      'Pode me confirmar valor, frete e prazo? 🧡'
    ]);
  }

  function customWithLink(data) {
    const d = data || {};
    const lines = [
      'Olá, Se Vira! 🎨 Acabei de montar minha personalização:',
      '',
      '*Cor:* ' + (clean(d.color) || '—'),
      '*Arquivo:* ' + (clean(d.photoName) || 'minha foto')
    ];
    if (clean(d.code)) lines.push('*Código do pedido:* ' + clean(d.code));
    if (clean(d.link)) lines.push('*Link do pedido:* ' + clean(d.link));
    lines.push('', 'O link tem o *layout* e a *foto original* para a Se Vira abrir e baixar. 🚀', '', 'Pode me confirmar valor, frete e prazo? 🧡');
    return joinLines(lines);
  }

  function cart(data) {
    const d = data || {};
    const items = Array.isArray(d.items) ? d.items : [];
    if (!items.length) return '';

    const blocks = items
      .map(function (entry, index) {
        const it = entry || {};
        const qty = Math.max(1, Math.floor(Number(it.qty) || 1));
        const lines = [
          index + 1 + '. *' + (clean(it.name) || 'Estampa') + '* — ' + (clean(it.category) || 'Se Vira'),
          '   Código: ' + (clean(it.code) || '—') +
            ' • Cor: ' + (clean(it.color) || '—') +
            ' • Tam: ' + (clean(it.size) || '—') +
            ' • Qtd: ' + qty
        ];
        if (clean(it.link)) lines.push('   Link: ' + clean(it.link));
        return lines.join('\n');
      })
      .join('\n\n');

    const header = [];
    if (clean(d.clientName)) header.push('*Cliente:* ' + clean(d.clientName));
    if (clean(d.phone)) header.push('*WhatsApp:* ' + clean(d.phone));
    if (clean(d.cep)) header.push('*CEP:* ' + clean(d.cep));
    if (clean(d.notes)) header.push('*Observações:* ' + clean(d.notes));

    const fallbackTotal = items.reduce(function (sum, it) {
      return sum + Math.max(1, Math.floor(Number(it && it.qty) || 1));
    }, 0);
    const totalPieces = Math.max(1, Math.floor(Number(d.totalPieces) || fallbackTotal));

    const lines = [
      '🛒 *Carrinho Se Vira*',
      '',
      'Olá! Finalizei meu carrinho 👇',
      ''
    ];
    if (header.length) {
      header.forEach(function (line) {
        lines.push(line);
      });
      lines.push('');
    }
    lines.push('*Itens:*', '', blocks, '', '*Total de peças:* ' + totalPieces, '', 'Pode confirmar *valores, frete e prazo*? 🧡');

    return joinLines(lines);
  }

  function customHelp() {
    return joinLines([
      'Olá! 👋 Quer personalizar uma peça e não sabe por onde começar?',
      '',
      'Me conta sua ideia — *tema, cor e onde a estampa vai ficar*. A gente te orienta e faz do seu jeito. 🧡',
      '',
      BRAND_LINE
    ]);
  }

  SV.whatsappMessages = {
    BRAND_LINE: BRAND_LINE,
    generic: generic,
    product: product,
    custom: custom,
    customWithLink: customWithLink,
    cart: cart,
    customHelp: customHelp
  };
})();
