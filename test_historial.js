// Demostración del sistema de historial físico
const historial = require('./historial_module');

async function demo() {
  console.log('=== SISTEMA DE HISTORIAL FÍSICO ===\n');
  
  // 1. Inicializar (crea la carpeta en %appdata%)
  console.log('1. Inicializando historial...');
  const inicializado = historial.inicializarHistorial();
  if (inicializado) {
    console.log('   ✓ Carpeta configurada y creada\n');
  } else {
    console.log('   ✗ Error al inicializar\n');
    return;
  }
  
  // 2. Guardar algunos mensajes (formato JSONL rápido)
  console.log('2. Guardando mensajes (formato JSONL apend-only)...');
  historial.guardarMensaje('usuario', 'Hola, ¿cómo estás?');
  historial.guardarMensaje('asistente', 'Estoy bien, gracias. ¿En qué puedo ayudarte?');
  historial.guardarMensaje('usuario', 'Vamos a jugar una partida de ajedrez');
  historial.guardarMensaje('asistente', 'Perfecto. Jugaré blancas.');
  console.log('   ✓ 4 mensajes guardados (append-only, nunca sobrescribe)\n');
  
  // 3. Guardar más mensajes para que haya múltiples archivos
  setTimeout(() => {
    historial.guardarMensaje('usuario', 'Segundo mensaje en posible fecha distinta');
    console.log('   ✓ Más mensajes guardados\n');
    
    // 4. Cargar índice del árbol (solo metadatos, rápido)
    console.log('3. Cargando índice del árbol (vista previa)...');
    const indice = historial.cargarIndiceArbol();
    console.log(`   Fechas en historial: ${Object.keys(indice).join(', ')}`);
    console.log('   ✓ Índice cargado (solo metadatos, sin contenido completo)\n');
    
    // 5. Cargar contenido de una sesión
    console.log('4. Cargando contenido de sesión...');
    const fechas = Object.keys(indice).sort().reverse();
    if (fechas.length > 0) {
      const primeraFecha = fechas[0];
      const archivos = indice[primeraFecha];
      if (archivos.length > 0) {
        const contenido = historial.cargarContenidoSesion(primeraFecha, archivos[0].nombre);
        console.log(`   Sesión ${primeraFecha}, archivo ${archivos[0].nombre}:`);
        console.log(`   - ${contenido.length} mensaje(s)`);
        if (contenido.length > 0) {
          console.log(`   - Primer mensaje: ${contenido[0].rol}: ${contenido[0].texto.substring(0, 60)}${contenido[0].texto.length > 60 ? '...' : ''}`);
        }
      }
    }
    console.log();
    
    // 6. Estadísticas
    console.log('5. Estadísticas generales:');
    const stats = historial.obtenerEstadisticas();
    console.log(`   - Total sesiones: ${stats.totalSesiones}`);
    console.log(`   - Total mensajes: ${stats.totalMensajes}`);
    console.log(`   - Fechas registradas: ${stats.fechas.join(', ')}\n`);
    
    // 7. Mostrar ruta física donde se guardaron los datos
    console.log('6. Ubicación física de los datos:');
    const appData = historial.getAppDataPath();
    console.log(`   %APPDATA%: ${appData}`);
    console.log(`   Carpeta real: ${appData}\\B-Chess\\historial`);
    console.log('   ✓ Los datos se guardan en el sistema real, no en el código\n');
    
    console.log('=== DEMOSTRACIÓN COMPLETADA ===');
    console.log('Características implementadas:');
    console.log('  □ Carpeta física en %APPDATA%');
    console.log('  □ Subcarpetas por fecha (YYYY-MM-DD)');
    console.log('  □ Formato JSONL (apend-only, rápido)');
    console.log('  □ Vista en árbol con metadatos');
    console.log('  □ Carga bajo demanda (lazy loading)');
    console.log('  □ Estadísticas rápidas');
  }, 300);
}

demo().catch(console.error);