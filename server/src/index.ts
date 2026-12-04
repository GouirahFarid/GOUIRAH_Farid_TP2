import { createApp } from "./app";

const port = Number(process.env.PORT) || 4000;
const animateurToken = process.env.ANIMATEUR_TOKEN ?? "";

if (!animateurToken) {
  console.warn("ANIMATEUR_TOKEN absent : l'espace animateur refusera toutes les connexions");
}

const { httpServer } = createApp({ animateurToken });

httpServer.listen(port, () => {
  console.log(`Serveur temps réel sur http://localhost:${port}`);
});
