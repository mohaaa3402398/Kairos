/* Icônes au trait, dessinées pour l'app. Aucun emoji. */
window.AppIcons = {
    play: '<svg class="pro-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.500v13l10.500-6.500z" fill="currentColor"/></svg>',
    pause: '<svg class="pro-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6v12M15 6v12" stroke-width="2.600"/></svg>',
    prev: '<svg class="pro-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6v12l-9-6zM6 6v12"/></svg>',
    next: '<svg class="pro-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6v12l9-6zM18 6v12"/></svg>',
    shuffle: '<svg class="pro-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h3c5 0 5 10 10 10h3M4 17h3c1.800 0 2.900-1.200 3.800-2.800M13.200 9.800C14.100 8.200 15.200 7 17 7h3M18 4.500 20.500 7 18 9.500M18 14.500l2.500 2.500-2.500 2.500"/></svg>',
    repeat: '<svg class="pro-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 11V9.500A2.500 2.500 0 0 1 7.500 7H19M16.500 4.500 19 7l-2.500 2.500M19 13v1.500a2.500 2.500 0 0 1-2.500 2.500H5M7.500 14.500 5 17l2.500 2.500"/></svg>',
    repeatOne: '<svg class="pro-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 11V9.500A2.500 2.500 0 0 1 7.500 7H19M16.500 4.500 19 7l-2.500 2.500M19 13v1.500a2.500 2.500 0 0 1-2.500 2.500H5M7.500 14.500 5 17l2.500 2.500M11.500 10.500 12.500 10v4"/></svg>',
    folder: '<svg class="pro-ico full" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4.200a1.500 1.500 0 0 1 1.100.5L12 7.500h7a2 2 0 0 1 2 2V17a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/></svg>',
    plus: '<svg class="pro-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
    search: '<svg class="pro-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.500"/><path d="m16 16 4 4"/></svg>',
    panel: '<svg class="pro-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.500" y="4.500" width="17" height="15" rx="3"/><path d="M9 4.500v15"/></svg>',
    sun: '<svg class="pro-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.600 5.600 7 7M17 17l1.400 1.400M18.400 5.600 17 7M7 17l-1.400 1.400"/></svg>',
    moon: '<svg class="pro-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M19.500 14.500A8 8 0 0 1 9.500 4.500a8 8 0 1 0 10 10z"/></svg>',
    auto: '<svg class="pro-ico" viewBox="0 0 24 24" aria-hidden="true"><rect x="3.500" y="5" width="17" height="11.500" rx="2"/><path d="M9 20h6"/></svg>',
    bell: '<svg class="pro-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 16.500V11a6 6 0 0 1 12 0v5.500l1.500 1.500h-15zM10 20.500h4"/></svg>',
    timer: '<svg class="pro-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="13.500" r="7"/><path d="M12 10v3.500l2 1.500M10 3.500h4"/></svg>',
    gear: '<svg class="pro-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/></svg>',
    left: '<svg class="pro-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="m14.500 6-6 6 6 6"/></svg>',
    right: '<svg class="pro-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="m9.500 6 6 6-6 6"/></svg>',
    check: '<svg class="pro-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="m6 12.500 4 4 8-9"/></svg>'
};

/* Aucune bulle au survol : le texte reste seulement pour les lecteurs d'écran. */
(() => {
    const clean = el => {
        const text = el.getAttribute("title");
        if (text === null) return;
        el.removeAttribute("title");
        if (text && !el.textContent.trim() && !el.hasAttribute("aria-label")) el.setAttribute("aria-label", text);
    };
    const all = node => {
        if (node.nodeType !== 1) return;
        clean(node);
        node.querySelectorAll("[title]").forEach(clean);
    };
    new MutationObserver(list => list.forEach(m => m.type === "attributes" ? clean(m.target) : m.addedNodes.forEach(all)))
        .observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["title"] });
    all(document.documentElement);
})();
