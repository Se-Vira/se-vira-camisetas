/* ==========================================================================
   Se Vira — Catálogo: normalização, busca sem acento, filtro e ordenação
   ========================================================================== */

(function () {
  'use strict';

  const raw = window.SE_VIRA_CATALOG;
  const SV = (window.SV = window.SV || {});

  if (!raw || !Array.isArray(raw.items) || !Array.isArray(raw.categories)) {
    SV.catalog = null;
    return;
  }

  const CATEGORY_SLUGS = {
    'pets': 'pets',
    'frases': 'frases',
    '8b81346b-00f4-4c57-bb90-60f1f75281e2': 'academia',
    'outras': 'outras',
    '286ce199-100f-4fbb-97a3-49bc37f1b6b5': 'personalizadas',
    '7c07650a-e24e-44fc-a35c-b7c64dc60db9': 'natal',
    'd118cc7e-3121-41b1-af05-1425fc8b0c3a': 'filmes',
    '599ca63e-86d1-47ec-91d3-562cac89e773': 'bebida'
  };

  const FEATURED_IDS = [
    'd7340367-35fb-4ac0-910e-1af5538771bc',
    'c9f75a1e-e7fd-472e-a3fa-f90c7d9a93e7',
    '82d2a6dd-6e14-4f6e-814c-e0df29540d6a',
    '4aaabce3-db1a-471b-90e8-b2cdcb73de77',
    '69d02697-912c-4bd9-a5be-d07a0ca6115f',
    'f371cef1-e6b1-460f-817c-9b7113d50881',
    '6ce3c4fb-db8b-42d4-976a-6cd69fe83cad',
    'db506b8a-8dde-4d6c-b7b4-899d47df10f5'
  ];

  function cleanSpaces(value) {
    return String(value == null ? '' : value).replace(/\s+/g, ' ').trim();
  }

  function normalizeText(value) {
    let text = cleanSpaces(value);
    if (typeof text.normalize === 'function') {
      text = text.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    }
    return text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, ' ')
      .trim();
  }

  function slugify(value) {
    return normalizeText(value).replace(/\s+/g, '-') || 'categoria';
  }

  function displayNameFor(rawName, category) {
    if (!rawName || /^exec(?:\s|$)/i.test(rawName)) {
      return 'Estampa de ' + (category ? category.name : 'Se Vira');
    }
    return rawName;
  }

  const categories = raw.categories.map(function (cat, index) {
    const id = String(cat.id);
    const name = cleanSpaces(cat.name) || 'Categoria';
    return {
      id: id,
      name: name,
      slug: CATEGORY_SLUGS[id] || slugify(name),
      count: 0,
      items: [],
      index: index
    };
  });

  const categoryById = {};
  const categoryBySlug = {};
  categories.forEach(function (cat) {
    categoryById[cat.id] = cat;
    categoryBySlug[cat.slug] = cat;
  });

  const items = raw.items.map(function (item, index) {
    const category = categoryById[item.category] || {
      id: String(item.category || ''),
      name: 'Outras estampas',
      slug: 'outras'
    };
    const rawName = cleanSpaces(item.name);
    const displayName = displayNameFor(rawName, category);
    const images = Array.isArray(item.images)
      ? item.images.filter(function (src) {
          return typeof src === 'string' && src.length > 0;
        })
      : [];
    const createdTs = Date.parse(item.createdAt || '') || 0;
    const id = String(item.id);
    const record = {
      id: id,
      name: item.name,
      rawName: rawName,
      displayName: displayName,
      categoryId: category.id,
      categoryName: category.name,
      categorySlug: category.slug,
      images: images.slice(),
      image: images[0] || '',
      imageCount: images.length,
      createdAt: item.createdAt || '',
      updatedAt: item.updatedAt || '',
      description: typeof item.description === 'string' ? item.description : '',
      characteristics: Array.isArray(item.characteristics) ? item.characteristics : [],
      featured: item.featured === true ? true : item.featured === false ? false : null,
      createdTs: createdTs,
      index: index,
      code: id.slice(0, 6),
      search: ''
    };
    record.search = normalizeText(
      [rawName, displayName, category.name, category.slug, id].join(' ')
    );
    return record;
  });

  items.forEach(function (item) {
    const cat = categoryById[item.categoryId];
    if (cat) cat.items.push(item);
  });
  categories.forEach(function (cat) {
    cat.count = cat.items.length;
  });

  const itemById = {};
  items.forEach(function (item) {
    itemById[item.id] = item;
  });

  const categoriesWithItems = categories.filter(function (cat) {
    return cat.count > 0;
  });
  const categoriesEmpty = categories.filter(function (cat) {
    return cat.count === 0;
  });
  const multiPhotoItems = items.filter(function (item) {
    return item.imageCount > 1;
  });

  const stats = {
    items: items.length,
    categories: categories.length,
    categoriesWithItems: categoriesWithItems.length,
    categoriesEmpty: categoriesEmpty.length,
    images: items.reduce(function (sum, item) {
      return sum + item.imageCount;
    }, 0),
    multiPhoto: multiPhotoItems.length
  };

  const collator =
    typeof Intl !== 'undefined' && Intl.Collator
      ? new Intl.Collator('pt-BR', { sensitivity: 'base', numeric: true })
      : null;

  function compareRecent(a, b) {
    return b.createdTs - a.createdTs || a.index - b.index;
  }

  function compareAz(a, b) {
    const cmp = collator
      ? collator.compare(a.displayName, b.displayName)
      : a.displayName.localeCompare(b.displayName);
    return cmp || a.index - b.index;
  }

  function compareZa(a, b) {
    return compareAz(b, a);
  }

  function filterItems(options) {
    const opts = options || {};
    const categorySlug =
      opts.category && opts.category !== 'todas' ? String(opts.category) : '';
    const queryNorm = normalizeText(opts.query || '');
    const tokens = queryNorm ? queryNorm.split(' ').filter(Boolean) : [];
    const order = opts.order || 'recentes';

    const list = items.filter(function (item) {
      if (categorySlug && item.categorySlug !== categorySlug) return false;
      if (tokens.length) {
        for (let i = 0; i < tokens.length; i++) {
          if (item.search.indexOf(tokens[i]) === -1) return false;
        }
      }
      return true;
    });

    if (order === 'az') list.sort(compareAz);
    else if (order === 'za') list.sort(compareZa);
    else list.sort(compareRecent);

    return list;
  }

  function getFeatured(limit) {
    const count = limit || FEATURED_IDS.length;
    const picked = [];
    const seen = {};
    function pick(item) {
      if (!item || seen[item.id] || picked.length >= count) return;
      seen[item.id] = true;
      picked.push(item);
    }

    // 1) Destaques explícitos definidos pelo software (ordem do catálogo)
    items.forEach(function (item) {
      if (item.featured === true) pick(item);
    });

    // 2) Destaques legados (mantidos, exceto os marcados featured:false)
    FEATURED_IDS.forEach(function (id) {
      const item = itemById[id];
      if (item && item.featured !== false) pick(item);
    });

    // 3) Preenche com recentes que não foram excluídos explicitamente
    if (picked.length < count) {
      const recent = items.slice().sort(compareRecent);
      for (let i = 0; i < recent.length && picked.length < count; i++) {
        if (recent[i].featured !== false) pick(recent[i]);
      }
    }

    return picked.slice(0, count);
  }

  function getRandomItem(excludeId) {
    if (!items.length) return null;
    let pool = items;
    if (excludeId) {
      pool = items.filter(function (item) {
        return item.id !== excludeId;
      });
      if (!pool.length) pool = items;
    }
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function altFor(item) {
    const base = item.displayName;
    const prefix = /^estampa\b/i.test(base) ? '' : 'Estampa ';
    return prefix + base + ' — ' + item.categoryName;
  }

  SV.catalog = {
    raw: raw,
    items: items,
    categories: categories,
    categoriesWithItems: categoriesWithItems,
    categoriesEmpty: categoriesEmpty,
    multiPhotoItems: multiPhotoItems,
    stats: stats,
    featuredIds: FEATURED_IDS.slice(),
    brand: raw.brand || 'SE VIRA',
    headline: raw.headline || 'Personalidade que dá para vestir.',
    intro:
      raw.intro ||
      'Explore as estampas, encontre a sua favorita e veja os detalhes de cada modelo.',
    footerPhrase: raw.footer || 'Encontre sua estampa. Faça do seu jeito.',
    accent: raw.accent || '#ff6a00',
    normalizeText: normalizeText,
    cleanSpaces: cleanSpaces,
    altFor: altFor,
    filterItems: filterItems,
    getFeatured: getFeatured,
    getRandomItem: getRandomItem,
    getItemById: function (id) {
      return itemById[String(id)] || null;
    },
    getCategoryById: function (id) {
      return categoryById[String(id)] || null;
    },
    getCategoryBySlug: function (slug) {
      const key = String(slug == null ? '' : slug)
        .trim()
        .toLowerCase();
      return categoryBySlug[key] || null;
    }
  };
})();
