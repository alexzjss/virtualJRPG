// PROMPT-BASE DE ESTILO dos sprites do billboard. É a parte crítica da geração: tudo que a IA desenha passa por aqui.
// Direção (skills arte-anime, atmosfera-dark-shounen, cel-anime-3d e billboard-ia):
//   rosto e proporção dos PNGs do usuário (public/characters/thomas-frente.png é a referência oficial: anime limpo,
//   corpo inteiro, ~6,5–7 cabeças, cel shading) + linha de tinta mais grossa e sombra de corte duro e fria no estilo
//   ufotable/Kimetsu. Fundo transparente, corpo inteiro, pés no chão, mesma escala em todos os quadros, nada cortado.
// Os prompts vão em inglês (os modelos de imagem seguem melhor), os comentários em português.
// Mudou algo aqui: regere UM quadro de teste (`--so parado-frente-0 --regerar`) e compare com thomas-frente.png antes do resto.
import type { DirecaoSprite, PedidoSprite, PoseSprite } from '../../shared/tipos';

/** Estilo comum a toda imagem (ficha de modelo, quadros, retrato). */
export const ESTILO = [
  'Japanese TV anime production art, dark shounen in the style of Demon Slayer (ufotable), Naruto Shippuden and Bleach.',
  'Clean cel animation drawing: bold dark ink line art, noticeably THICKER on the outer silhouette (about 2x the interior lines),',
  'thin interior lines for folds, hair strands and armor plates; line color very dark blue-black (#14171f), never pure gray.',
  'Flat colors in exactly two tones per material: base tone plus ONE hard-edged shadow tone with a sharp cut (no gradient, no soft airbrush),',
  'shadows tinted COLD (blue-violet, indigo), never gray or brown; optional single crisp specular band only on hair ("angel ring") and metal blades.',
  'Light comes from the upper left; shadow shapes are graphic and decisive, like a key animation frame.',
  'Anime face: large expressive eyes with a highlight, simplified nose (no nose shadow), small mouth; spiky hair locks with clear shapes.',
  'Shounen proportions: 6.5 to 7 heads tall, long legs, hands and feet slightly large, strong readable silhouette.',
  'Muted, slightly desaturated palette of a night episode; saturation only in eyes, elemental accents and the character accent color.',
].join(' ');

/** Enquadramento e câmera: o que garante escala, pés e silhueta iguais entre quadros. */
export const ENQUADRAMENTO = [
  'Full body, head to toe, the WHOLE character inside the image: hair tips, weapon, cape, sleeves and feet must NOT be cropped.',
  'Orthographic camera at chest height, perfectly level, no perspective distortion, no foreshortening, no dutch angle, no close-up.',
  'Character centered horizontally; feet planted on an invisible flat ground line at about 5% above the bottom edge.',
  'When standing upright, the character height (top of head to soles) fills about 80% of the image height. Keep this exact scale.',
  'Single character only, no shadow on the ground, no ground plane, no scenery, no text, no watermark, no frame, no signature.',
].join(' ');

/** Fundo: transparente quando o provedor sabe; senão verde chapado para o recorte (ferramentas/sprites/imagem.ts). */
export function fundo(transparente: boolean): string {
  return transparente
    ? 'Transparent background (alpha), absolutely nothing behind the character.'
    : 'Perfectly flat solid pure green background (#00FF00) filling the entire image, no gradient, no texture, no shadow, no rim of green on the character; the character must not contain pure green.';
}

/** O que nunca pode aparecer (ComfyUI usa como prompt negativo; os outros recebem como "Avoid"). */
export const NEGATIVO = [
  'photorealistic', '3d render', 'cgi', 'pbr', 'soft shading', 'airbrush', 'gradient shading', 'painterly', 'watercolor', 'sketch',
  'chibi', 'super deformed', 'western cartoon', 'pixel art', 'lineless', 'thin lineart', 'gray shadows', 'blurry', 'lowres',
  'cropped', 'out of frame', 'cut off feet', 'cut off weapon', 'close-up', 'perspective distortion', 'multiple characters',
  'background scenery', 'ground shadow', 'text', 'watermark', 'signature', 'extra limbs', 'extra fingers', 'deformed hands',
].join(', ');

/** Direção na tela. Perfil sempre voltado para a DIREITA da imagem; o outro lado é o mesmo quadro espelhado no jogo. */
export const DIRECAO: Record<DirecaoSprite, string> = {
  frente: 'View: front view, facing the viewer, body squared to the camera (at most 10 degrees of turn).',
  perfil: 'View: strict side profile facing to the RIGHT of the image (the character looks and moves toward the right edge); we see the right side of the body. Nothing mirrored, same costume details as the reference.',
  costas: 'View: back view, seen from directly behind, the face is not visible; show the back of the hair, cape/haori and back of the costume exactly as the reference.',
};

/** Cada pose, quadro a quadro (o número de quadros segue QUADROS_POSE de shared/tipos.ts). */
export const POSE: Record<PoseSprite, { geral: string; quadros: string[] }> = {
  parado: {
    geral: 'Idle battle stance, guard up, weight centered, calm and solemn, ready to fight. Two-frame breathing loop: the two frames must be almost identical, only chest, shoulders and hair/cape tips move a few pixels.',
    quadros: [
      'Frame 1 of 2 (inhale): shoulders slightly raised, hair and cape tips lifted by a light wind.',
      'Frame 2 of 2 (exhale): shoulders settled 2-3% lower, hair and cape tips falling back. Same feet position as frame 1.',
    ],
  },
  andar: {
    geral: 'Walk cycle in anime key poses, purposeful heavy step, arms swinging opposite to legs, cape and hair trailing back. Feet stay on the ground line.',
    quadros: [
      'Frame 1 of 4 (contact): front heel touching the ground, legs widest apart, opposite arm forward.',
      'Frame 2 of 4 (down/passing): body lowest, back leg passing beside the supporting leg.',
      'Frame 3 of 4 (contact, other leg): mirror of frame 1 with the OTHER leg in front and the other arm forward.',
      'Frame 4 of 4 (up/passing): body highest, the other leg passing; cape and hair swing the other way.',
    ],
  },
  ataque: {
    geral: 'Signature melee attack with the character weapon (or fists if unarmed), dynamic line of action, strong shounen key poses.',
    quadros: [
      'Frame 1 of 3 (anticipation): coiled wind-up, weapon or fist pulled far back, knees bent, weight on the back foot, intense eyes.',
      'Frame 2 of 3 (strike, impact frame): full extension of the blow toward the facing direction, front foot stepped forward, body stretched along the line of action, cape and hair blown back hard, a few graphic ink speed streaks hugging the weapon arc (drawn lines, not particles).',
      'Frame 3 of 3 (recovery): follow-through after the blow, weapon low, body settling, cape still floating.',
    ],
  },
  conjurar: {
    geral: 'Casting / channeling a technique: hand seal or open palm forward, aura gathering as a DRAWN flat anime effect in the accent color (2-tone flame-like shapes with dark outline, not glowing particles).',
    quadros: [
      'Frame 1 of 2 (gather): both hands close to the chest forming a seal, eyes focused, small drawn aura flames around the hands.',
      'Frame 2 of 2 (release, impact frame): arm thrust forward, palm open toward the facing direction, larger drawn aura burst at the hand, hair blown up.',
    ],
  },
  atingido: {
    geral: 'Hit reaction: torso snapped backward, head turned from the blow, one eye shut, teeth clenched, arms thrown out, feet still on the ground line, cape whipping forward.',
    quadros: ['Single key frame of being struck hard.'],
  },
  aparar: {
    geral: 'Parry/block: weapon or forearms raised crosswise in front of the body catching a blow, braced low stance, sparks drawn as a small flat 4-point star at the contact point.',
    quadros: ['Single key frame of a perfect parry.'],
  },
  esquivar: {
    geral: 'Dodge: quick sidestep/back-step, body leaning sharply away, one foot sliding on the ground line, the other lifted, hair and cape trailing. Feet must stay inside the image.',
    quadros: ['Single key frame of a dodge.'],
  },
  caido: {
    geral: 'Downed / knocked out: lying on the ground on the side, body along the ground line, head toward the left of the image, eyes closed, weapon dropped beside the hand, cape spread on the ground. Whole body inside the image.',
    quadros: ['Single key frame, motionless on the ground.'],
  },
  vitoria: {
    geral: 'Victory pose, solemn and tragic (not cheerful): standing tall, weapon lowered or sheathed, head slightly bowed, eyes half closed, wind moving the cape. Silence after the battle.',
    quadros: ['Single key frame of a quiet victory.'],
  },
};

function base(p: PedidoSprite): string {
  return `Character: ${p.nome}. ${p.descricao.trim()} Accent color ${p.cor}.`;
}

/** 1) Ficha de modelo (turnaround) — a referência de personagem gerada primeiro. */
export function promptFicha(p: PedidoSprite, transparente: boolean, temReferencia: boolean): string {
  return [
    'Official anime CHARACTER MODEL SHEET (settei / turnaround) of ONE character, three full-body views side by side with equal spacing:',
    'LEFT: front view; CENTER: side profile facing RIGHT; RIGHT: back view. Neutral relaxed standing pose (A-pose with arms slightly away from the body), same height and same ground line in the three views, nothing overlapping.',
    temReferencia
      ? 'Copy the attached reference image EXACTLY: same face, hair, eye color, costume, colors, accessories and proportions. Do not redesign, do not add or remove items.'
      : '',
    base(p), ESTILO,
    'Full bodies, head to toe, all three views fully inside the image, feet on the same baseline near the bottom.',
    'Orthographic, level camera at chest height. No text, no labels, no arrows.',
    fundo(transparente),
    `Avoid: ${NEGATIVO}.`,
  ].filter(Boolean).join('\n');
}

/** 2) Um quadro de pose, condicionado à ficha de modelo (e ao quadro anterior da mesma animação, se houver). */
export function promptQuadro(p: PedidoSprite, pose: PoseSprite, dir: DirecaoSprite, quadro: number, transparente: boolean, comAnterior: boolean): string {
  const d = POSE[pose];
  return [
    'Single animation key frame for a 2D game sprite (HD-2D billboard), drawn as a frame of a Japanese TV anime.',
    'The attached images are the model sheet of this character: keep IDENTICAL face, hair, eye color, costume, colors, accessories, weapon and proportions. Do not redesign anything.',
    comAnterior ? 'One attached image is the previous frame of this same animation: keep the same scale, same ground line, same lighting and continue the motion from it.' : '',
    base(p),
    DIRECAO[dir],
    `Pose: ${d.geral}`,
    d.quadros[quadro] ?? '',
    ESTILO,
    ENQUADRAMENTO,
    fundo(transparente),
    `Avoid: ${NEGATIVO}.`,
  ].filter(Boolean).join('\n');
}

/** 3) Retrato do cut-in (busto, olhar intenso). */
export function promptRetrato(p: PedidoSprite, transparente: boolean): string {
  return [
    'Anime cut-in portrait of the character from the attached model sheet: bust shot from the chest up, three-quarter view facing right,',
    'intense determined eyes, dramatic hard cel shadow across one side of the face (cold blue-violet), hair moving in the wind.',
    'Keep IDENTICAL face, hair, eye color and costume. Head fully inside the image.',
    base(p), ESTILO, fundo(transparente),
    `Avoid: ${NEGATIVO}.`,
  ].join('\n');
}

/** Camada separada (cabelo/capa/arma) para o balanço estilo Live2D: só a parte, mesma posição e escala do quadro. */
export function promptCamada(p: PedidoSprite, parte: 'cabelo' | 'capa' | 'arma', dir: DirecaoSprite, transparente: boolean): string {
  const nome = { cabelo: 'the hair only (no head, no face)', capa: 'the cape / haori / coat tails only', arma: 'the weapon only' }[parte];
  return [
    `Isolate ${nome} of the character in the attached frame, at EXACTLY the same position, size and angle as in that frame,`,
    'as a separate transparent layer for animation; everything else removed. Same line art and two-tone cel shading.',
    DIRECAO[dir], base(p), ESTILO, fundo(transparente),
  ].join('\n');
}

/** Fatores de altura esperada da caixa do quadro em relação à pose de pé (usados para detectar escala fora do padrão). */
export const ALTURA_RELATIVA: Record<PoseSprite, number> = {
  parado: 1, andar: 1, ataque: 0.95, conjurar: 1, atingido: 0.95, aparar: 0.88, esquivar: 0.9, caido: 0.3, vitoria: 1,
};
