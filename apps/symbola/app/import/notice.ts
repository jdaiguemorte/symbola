// Lot 71g (HUB-14, P-16, P-18 ; maquette 12) — le message d'erreur d'un fichier déposé, placé sous la
// zone de dépôt : « Erreur : » et ce qui ne va pas, puis quoi faire, et les boutons qui font la suite.
// Les textes sont écrits par le serveur dans la langue de la planner ; l'écran ne fait que les montrer.

// Ce que fait un bouton du message :
// - `resubmit` : renvoie le même fichier, déjà choisi, à une autre porte (sans le redéposer) ;
// - `link` : mène à une page (saisir les noms et la date, l'aide) ;
// - `chooseFile` : rouvre le choix du fichier.
export type ImportNoticeAction =
  | { kind: "resubmit"; label: string; entityType: string; takeoverKind?: string; keep?: true; force?: true }
  | { kind: "link"; label: string; href: string }
  | { kind: "chooseFile"; label: string };

export type ImportNotice = {
  message: string;
  // La suite proposée, en question (« Le reprendre comme programme du jour J ? »), et ce qu'elle fait.
  question?: string;
  detail?: string;
  actions: ImportNoticeAction[];
};
