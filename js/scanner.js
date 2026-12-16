const SCANNER_TARGET = '#scanner';

export function startScanner(onCodeDetected, onStatus) {
  if (!window.Quagga) {
    onStatus('No se pudo cargar el lector de códigos. Comprueba tu conexión y recarga la página.');
    return;
  }

  window.Quagga.init({
    inputStream: {
      type: 'LiveStream',
      constraints: { facingMode: 'environment' },
      target: document.querySelector(SCANNER_TARGET),
      area: { top: '18%', right: '8%', left: '8%', bottom: '18%' }
    },
    locator: { patchSize: 'medium', halfSample: true },
    numOfWorkers: navigator.hardwareConcurrency ? Math.min(navigator.hardwareConcurrency, 4) : 2,
    decoder: {
      readers: ['ean_reader', 'ean_8_reader', 'upc_reader']
    },
    locate: true
  }, error => {
    if (error) {
      console.error('Error al iniciar Quagga:', error);
      onStatus('No se pudo iniciar la cámara. Revisa los permisos y utiliza HTTPS.');
      return;
    }

    window.Quagga.start();
    onStatus('Cámara activa. Coloca el código de barras dentro del recuadro.');
  });

  window.Quagga.onDetected(result => {
    const code = result?.codeResult?.code;
    if (code) onCodeDetected(code);
  });
}
