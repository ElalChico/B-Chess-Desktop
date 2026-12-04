// qr-scanner.js — Escáner QR en vivo con getUserMedia + jsQR (vendorizado).
// Expone BCHESS_QR.scan(onDetected) y BCHESS_QR.stop().
// Fallback a archivo si no hay cámara. Usa el mismo parser bchess://pair.

(function (global) {
  'use strict';

  var activeStream = null;
  var activeOverlay = null;
  var scanning = false;

  function applyToJoin(code) {
    var input = document.getElementById('join-code');
    if (input) {
      input.value = code;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    var confirm = document.getElementById('btn-join-confirm');
    if (confirm) confirm.click();
  }

  function handle(value) {
    var payload = global.BCHESS_QR_PAYLOAD && global.BCHESS_QR_PAYLOAD.parse(value);
    var code = payload && (payload.code || payload.short || payload.mac || payload.ip);
    if (code) {
      stop();
      if (global.showToast) global.showToast('QR detectado: ' + code);
      applyToJoin(code);
    }
  }

  function scan(onDetected) {
    stop();
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      fileFallback(onDetected);
      return;
    }

    navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
      .then(function (stream) {
        activeStream = stream;
        var overlay = document.createElement('div');
        overlay.style.cssText = 'position:fixed;inset:0;background:#000;z-index:10000;display:flex;flex-direction:column;align-items:center;justify-content:center;';
        var video = document.createElement('video');
        video.setAttribute('playsinline', '');
        video.style.cssText = 'width:min(90vw,560px);border-radius:12px;';
        video.srcObject = stream;
        var close = document.createElement('button');
        close.textContent = 'Cancelar';
        close.className = 'btn btn-warning';
        close.style.cssText = 'margin-top:16px;';
        overlay.appendChild(video);
        overlay.appendChild(close);
        document.body.appendChild(overlay);
        activeOverlay = overlay;
        close.addEventListener('click', stop);

        var canvas = document.createElement('canvas');
        var ctx = canvas.getContext('2d', { willReadFrequently: true });
        scanning = true;

        video.play().then(function () {
          function tick() {
            if (!scanning) return;
            if (video.readyState === video.HAVE_ENOUGH_DATA) {
              canvas.width = video.videoWidth;
              canvas.height = video.videoHeight;
              ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
              var imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
              var qr = global.jsQR && global.jsQR(imageData.data, imageData.width, imageData.height, { inversionAttempts: 'dontInvert' });
              if (qr && qr.data) {
                var value = qr.data;
                if (onDetected) onDetected(value); else handle(value);
                return;
              }
            }
            requestAnimationFrame(tick);
          }
          requestAnimationFrame(tick);
        });
      })
      .catch(function () {
        if (global.showToast) global.showToast('Sin cámara. Elige una imagen o escribe el código.');
        fileFallback(onDetected);
      });
  }

  function fileFallback(onDetected) {
    var input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.style.display = 'none';
    input.addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function (evt) {
        var img = new Image();
        img.onload = function () {
          var canvas = document.createElement('canvas');
          canvas.width = img.width; canvas.height = img.height;
          var ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0);
          var data = ctx.getImageData(0, 0, canvas.width, canvas.height);
          var qr = global.jsQR && global.jsQR(data.data, data.width, data.height, { inversionAttempts: 'dontInvert' });
          if (qr && qr.data) {
            if (onDetected) onDetected(qr.data); else handle(qr.data);
          } else if (global.showToast) {
            global.showToast('No se detectó código QR');
          }
        };
        img.src = evt.target.result;
      };
      reader.readAsDataURL(file);
    });
    document.body.appendChild(input);
    input.click();
  }

  function stop() {
    scanning = false;
    if (activeStream) {
      activeStream.getTracks().forEach(function (t) { t.stop(); });
      activeStream = null;
    }
    if (activeOverlay && activeOverlay.parentNode) {
      activeOverlay.parentNode.removeChild(activeOverlay);
      activeOverlay = null;
    }
  }

  global.BCHESS_QR = { scan: scan, stop: stop, handle: handle };
})(window);
