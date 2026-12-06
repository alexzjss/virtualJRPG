// Página provisória do v2 — a mesa online de verdade vem com o agente de rede.
const app = document.getElementById('app');
if (app) {
  app.innerHTML = `
    <h1>virtualJRPG v2</h1>
    <p>Reescrita em andamento (veja <code>docs/DESIGN.md</code>). Demos offline de cada módulo:</p>
    <ul>
      <li><a href="/demos/mundo.html">mundo</a> — exploração</li>
      <li><a href="/demos/batalha.html">batalha</a> — combate</li>
      <li><a href="/demos/vitrine.html">vitrine</a> — rigs lado a lado</li>
      <li><a href="/demos/mandala.html">mandala</a> — grafo de habilidades</li>
    </ul>`;
}
