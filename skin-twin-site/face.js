/* On-device face landmarks. Falls back to a default face if none is found. */
(function () {
  "use strict";
  let ready = null;
  const script = src => new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = no; document.head.appendChild(s); });
  async function load() {
    if (!window.faceapi) await script("vendor/face-api.js");
    if (!window.FACE_MODELS) await script("vendor/face-models.js");
    const fa = window.faceapi, tf = fa.tf;
    try { await tf.setBackend("webgl"); await tf.ready(); } catch (e) { await tf.setBackend("cpu"); await tf.ready(); }
    for (const [key, net] of [["det", fa.nets.tinyFaceDetector], ["lm", fa.nets.faceLandmark68Net]]) {
      const m = window.FACE_MODELS[key], bytes = Uint8Array.from(atob(m.data), c => c.charCodeAt(0));
      net.loadFromWeightMap(tf.io.decodeWeights(bytes.buffer, m.manifest));
    }
    return fa;
  }
  async function find(canvas) {
    try {
      ready = ready || load();
      const fa = await ready;
      const hit = await fa.detectSingleFace(canvas, new fa.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: .35 })).withFaceLandmarks();
      return hit ? hit.landmarks.positions.map(p => [p.x, p.y]) : null;
    } catch (e) { console.warn("face landmarks unavailable", e); ready = null; return null; }
  }
  window.Face = { find };
})();
