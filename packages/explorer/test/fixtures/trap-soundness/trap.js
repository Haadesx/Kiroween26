window.wrapTab = function wrapTab(box) {
  box.addEventListener('keydown', (e) => {
    if (e.key !== 'Tab') return;
    const f = [...box.querySelectorAll('button,a[href],input')].filter((x) => x.offsetParent !== null);
    const i = f.indexOf(document.activeElement);
    e.preventDefault();
    const n = e.shiftKey ? (i <= 0 ? f.length - 1 : i - 1) : (i + 1) % f.length;
    f[n].focus();
  });
};
