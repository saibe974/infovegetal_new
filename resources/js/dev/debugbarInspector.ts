/**
 * Dev uniquement : ajoute une case « Inspecter » dans la Laravel Debugbar.
 * Cochée, le survol d'un élément affiche son composant React (fichier:ligne)
 * et un clic l'ouvre dans l'éditeur (via code-inspector-plugin).
 * L'état est mémorisé entre les rechargements.
 */

export {};

type InspectorElement = HTMLElement & { open: boolean };

const STORAGE_KEY = 'dev:code-inspector-open';

const getInspector = () =>
    document.querySelector<InspectorElement>('code-inspector-component');

const isStoredOpen = () => localStorage.getItem(STORAGE_KEY) === '1';

function setOpen(open: boolean) {
    localStorage.setItem(STORAGE_KEY, open ? '1' : '0');
    const inspector = getInspector();
    if (inspector) inspector.open = open;
}

function mountCheckbox(headerRight: Element) {
    if (headerRight.querySelector('[data-code-inspector-toggle]')) return;

    const label = document.createElement('label');
    label.dataset.codeInspectorToggle = '';
    label.className = 'phpdebugbar-indicator';
    label.title = 'Survol : affiche le composant · Clic : ouvre le fichier dans VS Code';
    label.style.cssText =
        'display:inline-flex;align-items:center;gap:4px;cursor:pointer;user-select:none;';

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.checked = isStoredOpen();
    checkbox.style.margin = '0';
    checkbox.addEventListener('change', () => setOpen(checkbox.checked));

    label.append(checkbox, document.createTextNode('Inspecter'));
    headerRight.append(label);
}

function syncInspector() {
    const inspector = getInspector();
    if (inspector && inspector.open !== isStoredOpen()) {
        inspector.open = isStoredOpen();
    }
}

// La Debugbar et le composant d'inspection sont créés après le chargement :
// on attend qu'ils apparaissent dans le DOM.
function tryMount() {
    const headerRight = document.querySelector('.phpdebugbar-header-right');
    if (headerRight) mountCheckbox(headerRight);
    syncInspector();
    return Boolean(headerRight && getInspector());
}

if (!tryMount()) {
    const observer = new MutationObserver(() => {
        if (tryMount()) observer.disconnect();
    });
    observer.observe(document.body, { childList: true, subtree: true });
}
