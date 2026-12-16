import { startScanner } from './scanner.js';

const elements = {
  scannerPlaceholder: document.querySelector('#scanner-placeholder'),
  scannerStatus: document.querySelector('#scanner-status'),
  list: document.querySelector('#article-list'),
  emptyState: document.querySelector('#empty-state'),
  referenceCount: document.querySelector('#reference-count'),
  unitCount: document.querySelector('#unit-count'),
  shareButton: document.querySelector('#share-button'),
  exportButton: document.querySelector('#export-button'),
  resetButton: document.querySelector('#reset-button'),
  backdrop: document.querySelector('#dialog-backdrop'),
  dialog: document.querySelector('#app-dialog'),
  dialogTitle: document.querySelector('#dialog-title'),
  dialogDescription: document.querySelector('#dialog-description'),
  detectedCode: document.querySelector('#detected-code'),
  form: document.querySelector('#dialog-form'),
  quantityInput: document.querySelector('#quantity-input'),
  quantityLabel: document.querySelector('#quantity-label'),
  dialogError: document.querySelector('#dialog-error'),
  cancelButton: document.querySelector('#dialog-cancel'),
  confirmButton: document.querySelector('#dialog-confirm'),
  toast: document.querySelector('#toast')
};

// El registro vive únicamente en memoria mientras la aplicación está abierta.
const articles = new Map();
let pendingCode = null;
let dialogAction = null;
let scannerLocked = false;
let toastTimeout;

function showToast(message) {
  elements.toast.textContent = message;
  elements.toast.classList.add('visible');
  window.clearTimeout(toastTimeout);
  toastTimeout = window.setTimeout(() => elements.toast.classList.remove('visible'), 2800);
}

function openDialog({ title, description, code = '', quantity = false, confirmText, action }) {
  dialogAction = action;
  elements.dialogTitle.textContent = title;
  elements.dialogDescription.textContent = description;
  elements.detectedCode.textContent = code;
  elements.detectedCode.hidden = !code;
  elements.quantityLabel.hidden = !quantity;
  elements.quantityInput.hidden = !quantity;
  elements.quantityInput.required = quantity;
  elements.quantityInput.value = '1';
  elements.confirmButton.textContent = confirmText;
  elements.dialogError.textContent = '';
  elements.backdrop.hidden = false;
  if (quantity) {
    window.setTimeout(() => elements.quantityInput.focus(), 30);
  } else {
    elements.cancelButton.focus();
  }
}

function closeDialog() {
  elements.backdrop.hidden = true;
  pendingCode = null;
  dialogAction = null;
  scannerLocked = false;
}

function renderArticles() {
  elements.list.replaceChildren();
  let totalUnits = 0;

  for (const [code, units] of articles) {
    totalUnits += units;
    const item = document.createElement('li');
    item.className = 'article-row';

    const details = document.createElement('div');
    const codeText = document.createElement('div');
    codeText.className = 'article-code';
    codeText.textContent = code;
    const meta = document.createElement('div');
    meta.className = 'article-meta';
    meta.textContent = 'Código EAN';
    details.append(codeText, meta);

    const actions = document.createElement('div');
    actions.className = 'article-actions';
    const unitText = document.createElement('strong');
    unitText.className = 'article-units';
    unitText.textContent = String(units);
    unitText.setAttribute('aria-label', units === 1 ? '1 unidad' : units + ' unidades');

    const remove = document.createElement('button');
    remove.className = 'remove-button';
    remove.type = 'button';
    remove.textContent = '×';
    remove.setAttribute('aria-label', 'Eliminar código ' + code);
    remove.addEventListener('click', () => {
      articles.delete(code);
      renderArticles();
      showToast('Artículo eliminado de la lista.');
    });

    actions.append(unitText, remove);
    item.append(details, actions);
    elements.list.append(item);
  }

  elements.referenceCount.textContent = String(articles.size);
  elements.unitCount.textContent = String(totalUnits);
  elements.emptyState.hidden = articles.size > 0;
  elements.shareButton.disabled = articles.size === 0;
  elements.exportButton.disabled = articles.size === 0;
}

function addArticle(code, units) {
  // Un EAN repetido actualiza la misma referencia y acumula sus unidades.
  articles.set(code, (articles.get(code) || 0) + units);
  renderArticles();
  showToast(articles.get(code) === units ? 'Artículo añadido.' : 'Unidades acumuladas en el artículo existente.');
}

function buildTextFile() {
  const rows = ['EAN\tUNIDADES'];
  for (const [code, units] of articles) rows.push(code + '\t' + units);
  return new Blob(['\uFEFF' + rows.join('\r\n') + '\r\n'], { type: 'text/plain;charset=utf-8' });
}

function downloadTextFile() {
  const url = URL.createObjectURL(buildTextFile());
  const link = document.createElement('a');
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  link.href = url;
  link.download = 'listado_EAN_' + timestamp + '.txt';
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function shareList() {
  if (articles.size === 0) return;
  const file = new File([buildTextFile()], 'listado_EAN.txt', { type: 'text/plain' });

  if (navigator.share && navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({
        title: 'Listado de artículos EAN',
        text: 'Listado de códigos EAN y unidades.',
        files: [file]
      });
    } catch (error) {
      if (error.name !== 'AbortError') showToast('No se pudo abrir el menú de compartir. Puedes exportar el TXT.');
    }
    return;
  }

  downloadTextFile();
  showToast('Este navegador no permite compartir archivos directamente. Se ha descargado el TXT.');
}

elements.form.addEventListener('submit', event => {
  event.preventDefault();
  if (dialogAction === 'add') {
    const units = Number(elements.quantityInput.value);
    if (!Number.isSafeInteger(units) || units < 1) {
      elements.dialogError.textContent = 'Introduce un número entero de unidades mayor que cero.';
      elements.quantityInput.focus();
      return;
    }
    addArticle(pendingCode, units);
  } else if (dialogAction === 'reset') {
    articles.clear();
    renderArticles();
    showToast('La lista se ha reiniciado.');
  }
  closeDialog();
});

elements.cancelButton.addEventListener('click', closeDialog);
elements.backdrop.addEventListener('click', event => {
  if (event.target === elements.backdrop) closeDialog();
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !elements.backdrop.hidden) closeDialog();
});

elements.resetButton.addEventListener('click', () => {
  if (articles.size === 0) {
    showToast('La lista ya está vacía.');
    return;
  }
  openDialog({
    title: '¿Reiniciar la lista?',
    description: 'Se eliminarán todos los artículos registrados en esta sesión. Esta acción no se puede deshacer.',
    confirmText: 'Reiniciar',
    action: 'reset'
  });
});

elements.exportButton.addEventListener('click', () => {
  if (articles.size === 0) return;
  downloadTextFile();
  showToast('Archivo TXT exportado.');
});
elements.shareButton.addEventListener('click', shareList);

function handleDetectedCode(code) {
  if (scannerLocked) return;
  scannerLocked = true;
  pendingCode = code;
  openDialog({
    title: 'Código detectado',
    description: 'Comprueba que la lectura es correcta e indica cuántas unidades has recibido.',
    code,
    quantity: true,
    confirmText: 'Añadir artículo',
    action: 'add'
  });
}

renderArticles();
startScanner(handleDetectedCode, message => {
  elements.scannerStatus.textContent = message;
  if (message.startsWith('Cámara activa')) elements.scannerPlaceholder.hidden = true;
});

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./service-worker.js')
      .catch(error => console.error('No se pudo registrar el service worker:', error));
  });
}
