// qr-scanner.js — Escáner QR en vivo con getUserMedia + jsQR (vendorizado).
// Al detectar un QR válido, conecta automáticamente a la sala P2P.
// Fallback a archivo si no hay cámara.

(function (global) {
  'use strict';

  var activeStream = null;
  var activeOverlay = null;
  var scanning = false;

  // Conectar al código escaneado usando connectNet de app.js
  function connectToCode(code) {
    var codeUpper = (code || '').trim().toUpperCase();
    if (!codeUpper) return;

    // Si el código viene de un payload bchess://pair, extraer el código de sala
    if (codeUpper.indexOf('BCHESS://PAIR') === 0) {
      var qs = codeUpper.split('?')[1] || '';
      var params = {};
      qs.split('&').forEach(function (kv) {
        var p = kv.split('=');
        if (p.length === 2) params[p[0].toLowerCase()] = decodeURIComponent(p[1]);
      });
      codeUpper = params.c || params.s || params.m || params.ip || codeUpper;
    }

    // Validar formato de código (4-12 alfanuméricos)
    if (!/^[A-Za-z0-9]{4,12}$/.test(codeUpper)) {
      if (global.showToast) global.showToast('Código QR no válido: ' + codeUpper);
      return;
    }

    // Detener escáner
    stop();

    // Conectar como invitado usando connectNet de app.js
    if (typeof connectNet === 'function') {
      savePublicHandle(BCHESS_PROFILE.getProfile().handle);
      connectNet(false, codeUpper);
    } else {
      // Fallback: poner en el campo y hacer click en unir
      var joinInput = document.getElementById('join-code');
      if (joinInput) {
        joinInput.value = codeUpper;
        joinInput.dispatchEvent(new Event('input', { bubbles: true }));
      }
      var joinConfirm = document.getElementById('btn-join-confirm');
      if (joinConfirm) joinConfirm.click();
    }

    if (global.showToast) global.showToast('Conectando a la sala: ' + codeUpper);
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
                if (onDetected) onDetected(value); else connectToCode(value);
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
            if (onDetected) onDetected(qr.data); else connectToCode(qr.data);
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

  global.BCHESS_QR = { scan: scan, stop: stop };
})(window);
