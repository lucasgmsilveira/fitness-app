import type { GymLogDB } from './database';
import {
  DEFAULT_PROGRAM_DESCRIPTION,
  DEFAULT_PROGRAM_ID,
  DEFAULT_PROGRAM_NAME,
  type Exercise,
  type FoodItem,
  type NutritionGoal,
  type Routine,
  type RoutineExercise,
  type WorkoutProgram,
} from './types';
import { INITIAL_FOODS, SEED_TIMESTAMP_V1 } from '../data/foodCatalog';

export {
  DEFAULT_PROGRAM_DESCRIPTION,
  DEFAULT_PROGRAM_ID,
  DEFAULT_PROGRAM_NAME,
  INITIAL_FOODS,
  SEED_TIMESTAMP_V1,
};
export const CURRENT_SEED_VERSION = '10';
export const SEED_TIMESTAMP_V4 = '2026-11-23T20:15:00.000Z';
export const SEED_TIMESTAMP_V6 = '2026-11-29T22:00:00.000Z';
export const SEED_TIMESTAMP_V7 = '2026-11-30T09:00:00.000Z';
export const SEED_TIMESTAMP_V8 = '2026-11-30T14:00:00.000Z';
export const SEED_TIMESTAMP_V9 = '2026-11-30T18:00:00.000Z';
export const SEED_TIMESTAMP_V10 = '2026-11-30T21:00:00.000Z';

export const INITIAL_PROGRAM: WorkoutProgram = {
  id: DEFAULT_PROGRAM_ID,
  name: DEFAULT_PROGRAM_NAME,
  description: DEFAULT_PROGRAM_DESCRIPTION,
  isActive: true,
  isArchived: false,
  createdAt: SEED_TIMESTAMP_V9,
  updatedAt: SEED_TIMESTAMP_V9,
};

export const INITIAL_EXERCISES: Exercise[] = [
  // Core e estabilidade
  { id: 'ex-prancha', name: 'Prancha Isométrica', muscleGroup: 'Core', equipment: 'Peso corporal', defaultRestSec: 60, trackingMode: 'time', notes: 'Manter pelve neutra, glúteos ativos e respiração diafragmática controlada.', createdAt: SEED_TIMESTAMP_V1 },
  { id: 'ex-dead-bug', name: 'Dead Bug', muscleGroup: 'Core', equipment: 'Peso corporal', defaultRestSec: 45, notes: 'Lombar totalmente apoiada no solo durante toda a execução; interromper extensão antes de arquear.', createdAt: SEED_TIMESTAMP_V1 },
  { id: 'ex-bird-dog', name: 'Bird-Dog', muscleGroup: 'Core', equipment: 'Peso corporal', defaultRestSec: 60, notes: 'Extensão controlada sem rodar o quadril nem elevar a perna acima da linha do tronco.', createdAt: SEED_TIMESTAMP_V1 },
  { id: 'ex-pallof-press', name: 'Pallof Press na Polia', muscleGroup: 'Core', equipment: 'Polia', defaultRestSec: 60, notes: 'Estabilidade anti-rotação com tronco firme, glúteos ativos e ombros nivelados.', createdAt: SEED_TIMESTAMP_V1 },
  { id: 'ex-prancha-lateral', name: 'Prancha Lateral', muscleGroup: 'Core', equipment: 'Peso corporal', defaultRestSec: 60, trackingMode: 'time', notes: 'Estabilidade anti-flexão lateral; flexionar joelhos se precisar reduzir a alavanca.', createdAt: SEED_TIMESTAMP_V1 },
  { id: 'ex-curl-up-mcgill', name: 'Curl-Up de McGill', muscleGroup: 'Core', equipment: 'Peso corporal', defaultRestSec: 45, notes: 'Mãos sob a lombar para preservar a curvatura neutra; elevar apenas cabeça e escápulas sem flexionar a coluna.', createdAt: SEED_TIMESTAMP_V6 },
  { id: 'ex-caminhada-unilateral', name: 'Caminhada Unilateral (Suitcase Carry)', muscleGroup: 'Core', equipment: 'Halteres', defaultRestSec: 60, notes: 'Carga em apenas uma mão; manter ombros nivelados e tronco vertical sem inclinação lateral.', createdAt: SEED_TIMESTAMP_V6 },

  // Peito
  { id: 'ex-supino-halter', name: 'Supino Reto com Halteres', muscleGroup: 'Peito', equipment: 'Halteres', defaultRestSec: 90, notes: 'Pés firmes no chão, lombar neutra (sem arco exagerado) e cotovelos a ~45° para poupar ombros.', createdAt: SEED_TIMESTAMP_V1 },
  { id: 'ex-crucifixo-halter', name: 'Crucifixo Reto com Halteres', muscleGroup: 'Peito', equipment: 'Halteres', defaultRestSec: 75, notes: 'Amplitude controlada com lombar apoiada no banco e leve flexão fixa de cotovelos.', createdAt: SEED_TIMESTAMP_V1 },
  { id: 'ex-supino-inclinado-halter', name: 'Supino Inclinado com Halteres', muscleGroup: 'Peito', equipment: 'Halteres', defaultRestSec: 90, notes: 'Banco a 30° mantendo tronco estável e evitando hiperextensão lombar.', createdAt: SEED_TIMESTAMP_V1 },
  { id: 'ex-supino-maquina', name: 'Supino na Máquina', muscleGroup: 'Peito', equipment: 'Máquina', defaultRestSec: 90, notes: 'Costas totalmente apoiadas, escápulas firmes no encosto e sem travar cotovelos no final.', createdAt: SEED_TIMESTAMP_V1 },
  { id: 'ex-supino-inclinado-maquina', name: 'Supino Inclinado na Máquina', muscleGroup: 'Peito', equipment: 'Máquina', defaultRestSec: 90, notes: 'Alternativa guiada para peitoral superior; costas apoiadas no encosto e escápulas retraídas.', createdAt: SEED_TIMESTAMP_V6 },
  { id: 'ex-crucifixo-maquina', name: 'Voador (Peck Deck)', muscleGroup: 'Peito', equipment: 'Máquina', defaultRestSec: 75, notes: 'Costas firmes no encosto; abrir apenas até linha confortável dos ombros sem forçar a cápsula anterior.', createdAt: SEED_TIMESTAMP_V1 },
  { id: 'ex-crossover-polia', name: 'Crossover (de cima para baixo)', muscleGroup: 'Peito', equipment: 'Polia', defaultRestSec: 75, notes: 'Base alternada e abdômen firme para estabilizar o tronco.', createdAt: SEED_TIMESTAMP_V1 },
  { id: 'ex-crossover-polia-baixa', name: 'Crossover de Baixo para Cima', muscleGroup: 'Peito', equipment: 'Polia', defaultRestSec: 75, notes: 'Base alternada estável e abdômen firme; elevar os braços em arco até a altura do peito superior.', createdAt: SEED_TIMESTAMP_V6 },
  { id: 'ex-flexao-bracos', name: 'Flexão de Braços (Apoio)', muscleGroup: 'Peito', equipment: 'Peso corporal', defaultRestSec: 75, notes: 'Corpo em prancha neutra com glúteos e abdômen ativos; cotovelos a ~45° do tronco.', createdAt: SEED_TIMESTAMP_V6 },

  // Costas
  { id: 'ex-puxada-alta', name: 'Puxada Frontal Aberta', muscleGroup: 'Costas', equipment: 'Polia', defaultRestSec: 90, notes: 'Iniciar deprimindo os ombros; evitar inclinar excessivamente o tronco para trás.', createdAt: SEED_TIMESTAMP_V1 },
  { id: 'ex-puxada-triangulo', name: 'Puxada Triângulo', muscleGroup: 'Costas', equipment: 'Polia', defaultRestSec: 90, notes: 'Pegada neutra confortável para ombros e cotovelos; coluna neutra e retorno controlado.', createdAt: SEED_TIMESTAMP_V1 },
  { id: 'ex-puxada-supinada', name: 'Puxada Supinada na Polia', muscleGroup: 'Costas', equipment: 'Polia', defaultRestSec: 90, notes: 'Pegada supinada na largura dos ombros mantém cotovelos junto ao tronco sem inclinar demais atrás.', createdAt: SEED_TIMESTAMP_V6 },
  { id: 'ex-pulldown-polia', name: 'Pulldown com Braços Estendidos', muscleGroup: 'Costas', equipment: 'Polia', defaultRestSec: 75, notes: 'Isola o latíssimo mantendo cotovelos levemente destravados, coluna neutra e abdômen firme.', createdAt: SEED_TIMESTAMP_V6 },
  { id: 'ex-remada-apoiada', name: 'Remada Apoiada no Banco', muscleGroup: 'Costas', equipment: 'Halteres', defaultRestSec: 90, notes: 'Apoie o peito no banco inclinado e puxe os halteres junto às costelas.', createdAt: SEED_TIMESTAMP_V1 },
  { id: 'ex-remada-maquina-aberta', name: 'Remada Máquina Aberta', muscleGroup: 'Costas', equipment: 'Máquina', defaultRestSec: 90, notes: 'Pegada pronada aberta. Puxe com os cotovelos afastados e aproxime as escápulas.', createdAt: '2026-11-24T12:00:00.000Z' },
  { id: 'ex-remada-convergente-unilateral', name: 'Remada Convergente Unilateral', muscleGroup: 'Costas', equipment: 'Máquina', defaultRestSec: 75, notes: 'Apoio de peito protege a lombar; puxar um lado por vez sem rodar o tronco nem compensar com o ombro.', createdAt: SEED_TIMESTAMP_V4 },
  { id: 'ex-remada-baixa', name: 'Remada Baixa Triângulo', muscleGroup: 'Costas', equipment: 'Polia', defaultRestSec: 90, notes: 'Manter tronco estável e coluna neutra sem balanço.', createdAt: SEED_TIMESTAMP_V1 },
  { id: 'ex-remada-unilateral', name: 'Serrote Apoiado no Banco', muscleGroup: 'Costas', equipment: 'Halteres', defaultRestSec: 75, notes: 'Apoiar mão/peito no banco inclinado sem girar a lombar.', createdAt: SEED_TIMESTAMP_V1 },
  { id: 'ex-face-pull', name: 'Face Pull na Polia', muscleGroup: 'Costas', equipment: 'Polia', defaultRestSec: 60, notes: 'Costelas encaixadas sem inclinar atrás; foco em rotação externa e saúde dos ombros.', createdAt: SEED_TIMESTAMP_V1 },
  { id: 'ex-elevacao-y-inclinado', name: 'Elevação em Y no Banco Inclinado', muscleGroup: 'Costas', equipment: 'Halteres', defaultRestSec: 60, notes: 'Peito apoiado no banco inclinado; elevar braços em Y com polegares para cima sem usar impulso.', createdAt: SEED_TIMESTAMP_V6 },

  // Ombros e Trapézio
  { id: 'ex-desenv-halter', name: 'Desenvolvimento com Halteres', muscleGroup: 'Ombros', equipment: 'Halteres', defaultRestSec: 90, notes: 'Sentado com encosto firme (~75–80°) e costelas encaixadas.', createdAt: SEED_TIMESTAMP_V1 },
  { id: 'ex-desenv-neutro-halter', name: 'Desenvolvimento Pegada Neutra', muscleGroup: 'Ombros', equipment: 'Halteres', defaultRestSec: 90, notes: 'Palmas voltadas uma para a outra no plano escapular reduzem estresse articular nos ombros; manter costas apoiadas.', createdAt: SEED_TIMESTAMP_V6 },
  { id: 'ex-desenv-maquina', name: 'Desenvolvimento na Máquina', muscleGroup: 'Ombros', equipment: 'Máquina', defaultRestSec: 90, notes: 'Costas totalmente apoiadas, costelas encaixadas e cotovelos levemente à frente do tronco para poupar ombros.', createdAt: SEED_TIMESTAMP_V1 },
  { id: 'ex-elevacao-frontal', name: 'Elevação Frontal Sentado', muscleGroup: 'Ombros', equipment: 'Halteres', defaultRestSec: 60, notes: 'Sentado com encosto para evitar balanço do tronco.', createdAt: SEED_TIMESTAMP_V1 },
  { id: 'ex-elevacao-lateral', name: 'Elevação Lateral', muscleGroup: 'Ombros', equipment: 'Halteres', defaultRestSec: 60, notes: 'Preferir sentado ou em pé com joelhos destravados; elevar no plano escapular (~30° à frente) até a linha dos ombros.', createdAt: SEED_TIMESTAMP_V1 },
  { id: 'ex-elevacao-lateral-cabo', name: 'Elevação Unilateral no Cabo', muscleGroup: 'Ombros', equipment: 'Polia', defaultRestSec: 60, notes: 'Tronco firme sem inclinação lateral excessiva.', createdAt: SEED_TIMESTAMP_V1 },
  { id: 'ex-voador-invertido', name: 'Voador Invertido', muscleGroup: 'Ombros', equipment: 'Máquina', defaultRestSec: 60, notes: 'Peito apoiado no encosto com ombros baixos; focar no deltoide posterior sem usar impulso.', createdAt: SEED_TIMESTAMP_V1 },
  { id: 'ex-crucifixo-inverso-halter', name: 'Crucifixo Inverso no Banco Inclinado', muscleGroup: 'Ombros', equipment: 'Halteres', defaultRestSec: 60, notes: 'Peito apoiado no banco inclinado elimina carga lombar; abrir braços lateralmente sem encolher ombros.', createdAt: SEED_TIMESTAMP_V6 },
  { id: 'ex-rotacao-externa-polia', name: 'Rotação Externa na Polia', muscleGroup: 'Ombros', equipment: 'Polia', defaultRestSec: 45, notes: 'Cotovelo fixo junto às costelas a 90°; girar apenas o antebraço para fora fortalecendo o manguito rotador.', createdAt: SEED_TIMESTAMP_V6 },
  { id: 'ex-encolhimento-apoiado', name: 'Encolhimento no Banco Inclinado', muscleGroup: 'Ombros', equipment: 'Halteres', defaultRestSec: 60, notes: 'Peito apoiado reduz compressão axial na coluna.', createdAt: SEED_TIMESTAMP_V1 },

  // Braços (Bíceps, Tríceps e Antebraços)
  { id: 'ex-rosca-halter', name: 'Rosca Direta Sentado (Banco Inclinado)', muscleGroup: 'Braços', equipment: 'Halteres', defaultRestSec: 60, notes: 'Costas apoiadas eliminam impulso lombar; cotovelos fixos e punhos neutros.', createdAt: SEED_TIMESTAMP_V1 },
  { id: 'ex-rosca-scott', name: 'Rosca Scott', muscleGroup: 'Braços', equipment: 'Máquina / Banco', defaultRestSec: 60, notes: 'Ajustar altura do banco para manter tronco ereto e controlar o fundo sem tranco no cotovelo.', createdAt: SEED_TIMESTAMP_V1 },
  { id: 'ex-rosca-martelo', name: 'Rosca Martelo', muscleGroup: 'Braços', equipment: 'Halteres', defaultRestSec: 60, notes: 'Pegada neutra reduz estresse em punhos e cotovelos; preferir sentado com encosto para estabilidade lombar.', createdAt: SEED_TIMESTAMP_V1 },
  { id: 'ex-rosca-polia-baixa', name: 'Rosca Direta na Polia Baixa', muscleGroup: 'Braços', equipment: 'Polia', defaultRestSec: 60, notes: 'Tensão contínua em todo o arco; joelhos destravados, abdômen firme e cotovelos ao lado do corpo.', createdAt: SEED_TIMESTAMP_V6 },
  { id: 'ex-rosca-concentrada', name: 'Rosca Concentrada Sentado', muscleGroup: 'Braços', equipment: 'Halteres', defaultRestSec: 60, notes: 'Cotovelo apoiado na face interna da coxa evita balanço de tronco e isola a flexão de cotovelo.', createdAt: SEED_TIMESTAMP_V6 },
  { id: 'ex-rosca-inversa-halter', name: 'Rosca Inversa com Halteres', muscleGroup: 'Braços', equipment: 'Halteres', defaultRestSec: 60, notes: 'Pegada pronada direciona o estímulo para o braquiorradial e extensores do antebraço; punhos alinhados.', createdAt: SEED_TIMESTAMP_V6 },
  { id: 'ex-flexao-punho-halter', name: 'Flexão de Punho com Halteres', muscleGroup: 'Braços', equipment: 'Halteres', defaultRestSec: 45, notes: 'Antebraços apoiados nas coxas ou banco com palmas para cima; mover apenas os punhos em amplitude confortável.', createdAt: SEED_TIMESTAMP_V6 },
  { id: 'ex-extensao-punho-halter', name: 'Extensão de Punho com Halteres', muscleGroup: 'Braços', equipment: 'Halteres', defaultRestSec: 45, notes: 'Antebraços apoiados com palmas para baixo; subir o dorso das mãos com carga leve e sem trancos.', createdAt: SEED_TIMESTAMP_V6 },
  { id: 'ex-suspensao-barra', name: 'Suspensão na Barra (Dead Hang)', muscleGroup: 'Braços', equipment: 'Peso corporal', defaultRestSec: 60, trackingMode: 'time', notes: 'Sustentar a pegada firme com ombros encaixados (sem soltar totalmente as escápulas) fortalecendo antebraços e mãos.', createdAt: SEED_TIMESTAMP_V6 },
  { id: 'ex-triceps-polia', name: 'Tríceps Corda na Polia', muscleGroup: 'Braços', equipment: 'Polia', defaultRestSec: 60, notes: 'Pegada neutra suave para cotovelos; cotovelos fixos ao lado do tronco e abdômen firme.', createdAt: SEED_TIMESTAMP_V1 },
  { id: 'ex-triceps-testa-halter', name: 'Tríceps Testa com Halteres', muscleGroup: 'Braços', equipment: 'Halteres', defaultRestSec: 60, notes: 'Deitado no banco reto com pés firmes (estabilidade total da coluna); cotovelos apontados para cima sem abrir demais.', createdAt: SEED_TIMESTAMP_V4 },
  { id: 'ex-triceps-frances-halter', name: 'Tríceps Francês Sentado', muscleGroup: 'Braços', equipment: 'Halteres', defaultRestSec: 60, notes: 'Sentado com encosto para estabilizar a coluna; descer apenas até amplitude confortável para ombros e cotovelos.', createdAt: SEED_TIMESTAMP_V1 },
  { id: 'ex-triceps-frances-polia', name: 'Tríceps Francês na Polia (Corda)', muscleGroup: 'Braços', equipment: 'Polia', defaultRestSec: 60, notes: 'Base alternada e abdômen travado para não arquear a lombar; estender os cotovelos à frente mantendo braços estáveis.', createdAt: SEED_TIMESTAMP_V6 },
  { id: 'ex-mergulho-maquina', name: 'Mergulho na Máquina (Tríceps Sentado)', muscleGroup: 'Braços', equipment: 'Máquina', defaultRestSec: 75, notes: 'Costas apoiadas eliminam carga axial; empurrar para baixo sem projetar os ombros à frente.', createdAt: SEED_TIMESTAMP_V6 },

  // Pernas
  { id: 'ex-leg-press', name: 'Leg Press 45°', muscleGroup: 'Pernas', equipment: 'Máquina', defaultRestSec: 120, notes: 'Regra de coluna: parar a descida antes de o quadril/lombar descolar do banco (sem butt wink) e não travar joelhos no topo.', createdAt: SEED_TIMESTAMP_V1 },
  { id: 'ex-agach-bulgaro', name: 'Agachamento Búlgaro', muscleGroup: 'Pernas', equipment: 'Halteres', defaultRestSec: 90, notes: 'Coluna neutra e joelho da frente alinhado ao pé; baixa carga axial na lombar.', createdAt: SEED_TIMESTAMP_V1 },
  { id: 'ex-agach-goblet', name: 'Agachamento Goblet com Halter', muscleGroup: 'Pernas', equipment: 'Halteres', defaultRestSec: 90, notes: 'Halter segurado junto ao peito favorece tronco ereto e coluna neutra; parar antes de perder curvatura lombar.', createdAt: SEED_TIMESTAMP_V6 },
  { id: 'ex-agach-sumo-halter', name: 'Agachamento Sumô com Halter', muscleGroup: 'Pernas', equipment: 'Halteres', defaultRestSec: 90, notes: 'Base aberta com pontas dos pés giradas ~30° e joelhos acompanhando os pés; tronco alto e neutro.', createdAt: SEED_TIMESTAMP_V6 },
  { id: 'ex-step-up-halter', name: 'Subida no Banco (Step-Up)', muscleGroup: 'Pernas', equipment: 'Halteres', defaultRestSec: 75, notes: 'Empurrar com a perna da frente sem impulsionar com a de trás; pelve nivelada e coluna neutra.', createdAt: SEED_TIMESTAMP_V6 },
  { id: 'ex-cadeira-extensora', name: 'Cadeira Extensora', muscleGroup: 'Pernas', equipment: 'Máquina', defaultRestSec: 75, notes: 'Costas e quadril firmes no encosto; eixo da máquina alinhado ao joelho sem trancos no topo.', createdAt: SEED_TIMESTAMP_V1 },
  { id: 'ex-cadeira-flexora', name: 'Cadeira Flexora Sentado', muscleGroup: 'Pernas', equipment: 'Máquina', defaultRestSec: 75, notes: 'Maior estabilidade pélvica e lombar; manter lombar colada no encosto durante toda a série.', createdAt: SEED_TIMESTAMP_V1 },
  { id: 'ex-mesa-flexora', name: 'Mesa Flexora', muscleGroup: 'Pernas', equipment: 'Máquina', defaultRestSec: 75, notes: 'Manter quadril pressionado contra o banco sem arquear a lombar na flexão.', createdAt: SEED_TIMESTAMP_V1 },
  { id: 'ex-elevacao-pelvica', name: 'Elevação Pélvica', muscleGroup: 'Pernas', equipment: 'Máquina / Barra', defaultRestSec: 90, notes: 'Foco em glúteos e posterior com baixo cisalhamento lombar; subir em bloco sem hiperextender a lombar.', createdAt: SEED_TIMESTAMP_V1 },
  { id: 'ex-ponte-gluteos', name: 'Ponte de Glúteos no Solo', muscleGroup: 'Pernas', equipment: 'Peso corporal', defaultRestSec: 60, notes: 'Costas apoiadas no colchonete; elevar o quadril contraindo glúteos e abdômen sem hiperextender a lombar.', createdAt: SEED_TIMESTAMP_V6 },
  { id: 'ex-pull-through-polia', name: 'Extensão de Quadril na Polia (Pull-Through)', muscleGroup: 'Pernas', equipment: 'Polia', defaultRestSec: 90, notes: 'Dobradiça de quadril com tração horizontal e baixo estresse axial; coluna neutra sem flexionar a lombar no fundo.', createdAt: SEED_TIMESTAMP_V6 },
  { id: 'ex-cadeira-adutora', name: 'Cadeira Adutora', muscleGroup: 'Pernas', equipment: 'Máquina', defaultRestSec: 60, notes: 'Costas apoiadas sem curvar a lombar; controlar a abertura sem trancos nos adutores e virilha.', createdAt: SEED_TIMESTAMP_V4 },
  { id: 'ex-cadeira-abdutora', name: 'Cadeira Abdutora', muscleGroup: 'Pernas', equipment: 'Máquina', defaultRestSec: 60, notes: 'Glúteo médio estabiliza a pelve e protege lombar e joelhos; manter costas apoiadas sem curvar à frente.', createdAt: SEED_TIMESTAMP_V1 },
  { id: 'ex-abducao-quadril-polia', name: 'Abdução de Quadril na Polia', muscleGroup: 'Pernas', equipment: 'Polia', defaultRestSec: 60, notes: 'Mão apoiada na torre para estabilidade; afastar a perna lateralmente sem inclinar o tronco.', createdAt: SEED_TIMESTAMP_V6 },
  { id: 'ex-panturrilha-sentado', name: 'Panturrilha no Leg Press 180° / Sentado', muscleGroup: 'Pernas', equipment: 'Máquina', defaultRestSec: 60, notes: 'Evita carga axial na coluna; joelhos destravados, pausa de 1s no alongamento sem quicar.', createdAt: SEED_TIMESTAMP_V1 },
  { id: 'ex-panturrilha-pe', name: 'Panturrilha em Pé', muscleGroup: 'Pernas', equipment: 'Máquina', defaultRestSec: 60, notes: 'Abdômen firme e coluna neutra; preferir variação sentada ou no Leg Press se houver sensibilidade lombar.', createdAt: SEED_TIMESTAMP_V1 },
  { id: 'ex-panturrilha-unilateral', name: 'Panturrilha Unilateral no Degrau', muscleGroup: 'Pernas', equipment: 'Halteres', defaultRestSec: 60, notes: 'Mão livre apoiada para equilíbrio; evita carga axial sobre os ombros e corrige assimetrias.', createdAt: SEED_TIMESTAMP_V6 },

  // Cardio e Mobilidade
  { id: 'ex-gato-camelo', name: 'Mobilidade Gato-Camelo (Suave)', muscleGroup: 'Cardio/Mobilidade', equipment: 'Peso corporal', defaultRestSec: 45, notes: 'Ciclo lento e confortável sem forçar extremos de amplitude; lubrificação articular para aquecimento.', createdAt: SEED_TIMESTAMP_V6 },
  { id: 'ex-alongamento-flexor-quadril', name: 'Mobilidade de Flexor de Quadril', muscleGroup: 'Cardio/Mobilidade', equipment: 'Peso corporal', defaultRestSec: 45, trackingMode: 'time', notes: 'Base semiajoelhada com retroversão pélvica suave (glúteo contraído) para alongar o quadril sem hiperextender a lombar.', createdAt: SEED_TIMESTAMP_V6 },
  { id: 'ex-esteira-caminhada', name: 'Esteira (Caminhada / Inclinada)', muscleGroup: 'Cardio/Mobilidade', equipment: 'Esteira', defaultRestSec: 30, trackingMode: 'cardio', notes: 'Passada fluida e postura ereta com coluna neutra; inclinação leve sem segurar firme no apoio.', createdAt: SEED_TIMESTAMP_V7 },
  { id: 'ex-bicicleta-ergometrica', name: 'Bicicleta Ergométrica', muscleGroup: 'Cardio/Mobilidade', equipment: 'Bicicleta Ergométrica', defaultRestSec: 30, trackingMode: 'cardio', notes: 'Ajustar a altura do selim para leve flexão do joelho no fundo e manter tronco neutro sem arredondar a região lombar.', createdAt: SEED_TIMESTAMP_V7 },
  { id: 'ex-mobilidade-ombros-dinamica', name: 'Mobilidade Dinâmica de Ombros', muscleGroup: 'Cardio/Mobilidade', equipment: 'Peso corporal', defaultRestSec: 30, trackingMode: 'reps', notes: 'Círculos amplos e escápulas móveis com costelas encaixadas e tronco estável.', createdAt: SEED_TIMESTAMP_V7 },
  { id: 'ex-rotacao-toracica', name: 'Rotação Torácica em 4 Apoios', muscleGroup: 'Cardio/Mobilidade', equipment: 'Peso corporal', defaultRestSec: 30, trackingMode: 'reps', notes: 'Rodar a parte alta das costas acompanhando com o olhar, mantendo pelve e lombar estáveis.', createdAt: SEED_TIMESTAMP_V7 },
  { id: 'ex-mobilidade-quadril-dinamica', name: 'Mobilidade Dinâmica de Quadril (Em Pé)', muscleGroup: 'Cardio/Mobilidade', equipment: 'Peso corporal', defaultRestSec: 30, trackingMode: 'reps', notes: 'Apoio estável na parede ou barra e balanço controlado no quadril sem compensar com a lombar.', createdAt: SEED_TIMESTAMP_V7 },
  { id: 'ex-alongamento-peitoral', name: 'Alongamento de Peitoral na Parede', muscleGroup: 'Cardio/Mobilidade', equipment: 'Peso corporal', defaultRestSec: 30, trackingMode: 'time', notes: 'Antebraço apoiado a ~90°; abertura suave sem compensar girando a lombar.', createdAt: SEED_TIMESTAMP_V7 },
  { id: 'ex-alongamento-posteriores-deitado', name: 'Alongamento de Posteriores Deitado', muscleGroup: 'Cardio/Mobilidade', equipment: 'Peso corporal', defaultRestSec: 30, trackingMode: 'time', notes: 'Deitado de costas com lombar apoiada no colchonete, mantendo joelho levemente destravado e sem forçar flexão lombar.', createdAt: SEED_TIMESTAMP_V7 },
  { id: 'ex-alongamento-gluteo-deitado', name: 'Alongamento de Glúteo Deitado (Figura 4)', muscleGroup: 'Cardio/Mobilidade', equipment: 'Peso corporal', defaultRestSec: 30, trackingMode: 'time', notes: 'Costas totalmente apoiadas no solo e puxada suave da coxa sem tirar o sacro do chão.', createdAt: SEED_TIMESTAMP_V7 },

  // Tendões e protocolos específicos (Isometria, Excêntrico, HSR)
  { id: 'ex-wall-sit-isometrico', name: 'Agachamento Isométrico na Parede (Wall Sit)', muscleGroup: 'Pernas', equipment: 'Peso corporal', defaultRestSec: 120, trackingMode: 'time', tendonProtocol: 'isometric', defaultDurationSec: 45, notes: 'Costas apoiadas na parede, joelhos a ~60–90° alinhados aos pés. Sustentar 45 s mantendo pelve neutra e respiração contínua.', createdAt: SEED_TIMESTAMP_V8 },
  { id: 'ex-agach-espanhol-isometrico', name: 'Agachamento Espanhol Isométrico (Faixa)', muscleGroup: 'Pernas', equipment: 'Faixa rígida / Cinta', defaultRestSec: 120, trackingMode: 'time', tendonProtocol: 'isometric', defaultDurationSec: 45, notes: 'Faixa rígida atrás dos joelhos com tíbias verticais e tronco ereto. Sustentar 45 s sem flexionar a lombar.', createdAt: SEED_TIMESTAMP_V8 },
  { id: 'ex-extensora-isometrica', name: 'Cadeira Extensora Isométrica (60°)', muscleGroup: 'Pernas', equipment: 'Máquina', defaultRestSec: 120, trackingMode: 'time', tendonProtocol: 'isometric', defaultDurationSec: 45, notes: 'Costas e quadril firmes no encosto; sustentar em ~60° de flexão do joelho por 45 s sem trancos.', createdAt: SEED_TIMESTAMP_V8 },
  { id: 'ex-panturrilha-excentrica-step', name: 'Panturrilha Excêntrica Unilateral no Degrau', muscleGroup: 'Pernas', equipment: 'Peso corporal / Halteres', defaultRestSec: 90, trackingMode: 'reps', tendonProtocol: 'eccentric', defaultTempo: '1-0-4', notes: 'Subir com ajuda das duas pernas e descer apenas com uma perna em 4 s (cadência 1-0-4) até amplitude confortável. Parar no plano neutro se houver desconforto insercional.', createdAt: SEED_TIMESTAMP_V8 },
  { id: 'ex-panturrilha-sentado-hsr', name: 'Panturrilha Sentado HSR (Lento e Pesado)', muscleGroup: 'Pernas', equipment: 'Máquina', defaultRestSec: 120, trackingMode: 'reps', tendonProtocol: 'hsr', defaultTempo: '3-0-3', notes: 'Protocolo HSR sentado (zero carga axial): 3 s para subir e 3 s para descer (cadência 3-0-3), progredindo de 3×15 para 4×6 ao longo das semanas.', createdAt: SEED_TIMESTAMP_V8 },
  { id: 'ex-ponte-isquiotibiais-isometrica', name: 'Ponte de Isquiotibiais Isométrica (Pés Afastados)', muscleGroup: 'Pernas', equipment: 'Peso corporal', defaultRestSec: 90, trackingMode: 'time', tendonProtocol: 'isometric', defaultDurationSec: 45, notes: 'Deitado com pés mais à frente (~125–135° de joelho) e coluna neutra; elevar o quadril em bloco e sustentar 45 s sem hiperextender a lombar.', createdAt: SEED_TIMESTAMP_V8 },
  { id: 'ex-flexora-sentado-hsr', name: 'Cadeira Flexora Sentado HSR', muscleGroup: 'Pernas', equipment: 'Máquina', defaultRestSec: 120, trackingMode: 'reps', tendonProtocol: 'hsr', defaultTempo: '3-0-3', notes: 'Lombar colada ao encosto; executar 3 s na flexão e 3 s no retorno (cadência 3-0-3), progredindo carga gradualmente (3×15 → 4×6 em semanas).', createdAt: SEED_TIMESTAMP_V8 },
  { id: 'ex-copenhagen-adaptada', name: 'Prancha de Copenhagen Adaptada (Joelho)', muscleGroup: 'Pernas', equipment: 'Banco / Peso corporal', defaultRestSec: 90, trackingMode: 'time', tendonProtocol: 'isometric', defaultDurationSec: 30, notes: 'Apoiar o joelho superior sobre banco baixo com tronco alinhado e coluna neutra; sustentar 30 s por lado sem deixar o quadril rodar.', createdAt: SEED_TIMESTAMP_V8 },
  { id: 'ex-rotacao-externa-isometrica', name: 'Rotação Externa Isométrica (Parede/Polia)', muscleGroup: 'Ombros', equipment: 'Peso corporal / Polia', defaultRestSec: 60, trackingMode: 'time', tendonProtocol: 'isometric', defaultDurationSec: 45, notes: 'Cotovelo junto às costelas a 90° e escápula encaixada; pressionar externamente contra parede ou polia travada por 45 s sem rodar o tronco.', createdAt: SEED_TIMESTAMP_V8 },
  { id: 'ex-extensao-punho-excentrica', name: 'Extensão de Punho Excêntrica (Cotovelo Lateral)', muscleGroup: 'Braços', equipment: 'Halteres', defaultRestSec: 60, trackingMode: 'reps', tendonProtocol: 'eccentric', defaultTempo: '1-0-4', notes: 'Antebraço apoiado na coxa com palma para baixo; auxiliar a subida se necessário e descer em 4 s controlados (cadência 1-0-4).', createdAt: SEED_TIMESTAMP_V8 },
  { id: 'ex-flexao-punho-excentrica', name: 'Flexão de Punho Excêntrica (Cotovelo Medial)', muscleGroup: 'Braços', equipment: 'Halteres', defaultRestSec: 60, trackingMode: 'reps', tendonProtocol: 'eccentric', defaultTempo: '1-0-4', notes: 'Antebraço apoiado na coxa com palma para cima; subir controlado e descer o punho em 4 s (cadência 1-0-4) sem trancos.', createdAt: SEED_TIMESTAMP_V8 },
  { id: 'ex-tibial-anterior-parede', name: 'Elevação Tibial na Parede (HSR / Excêntrico)', muscleGroup: 'Pernas', equipment: 'Peso corporal', defaultRestSec: 60, trackingMode: 'reps', tendonProtocol: 'hsr', defaultTempo: '3-0-3', notes: 'Costas totalmente apoiadas na parede com pés à frente e joelhos destravados; elevar os dedos em 3 s e descer em 3 s (cadência 3-0-3).', createdAt: SEED_TIMESTAMP_V8 },
];

export const WARMUP_TEMPLATES: Record<'upper' | 'lower', RoutineExercise[]> = {
  upper: [
    {
      exerciseId: 'ex-esteira-caminhada',
      section: 'warmup',
      trackingMode: 'cardio',
      targetSets: 1,
      targetReps: '5 min',
      targetDurationSec: 300,
      targetSpeedKmh: 5,
      targetInclinePct: 1,
      restSec: 30,
      notes: 'Caminhada leve para elevar a temperatura corporal e preparar as articulações com postura ereta.',
    },
    {
      exerciseId: 'ex-mobilidade-ombros-dinamica',
      section: 'warmup',
      trackingMode: 'reps',
      targetSets: 1,
      targetReps: '10-12',
      restSec: 30,
      notes: 'Preparar ombros e escápulas mantendo amplitude confortável e costelas encaixadas.',
    },
    {
      exerciseId: 'ex-rotacao-toracica',
      section: 'warmup',
      trackingMode: 'reps',
      targetSets: 1,
      targetReps: '6-8/lado',
      restSec: 30,
      notes: 'Mobilidade torácica com lombar estável. Em seguida, fazer 1–2 séries leves de aproximação no 1º exercício principal.',
    },
  ],
  lower: [
    {
      exerciseId: 'ex-esteira-caminhada',
      section: 'warmup',
      trackingMode: 'cardio',
      targetSets: 1,
      targetReps: '5 min',
      targetDurationSec: 300,
      targetSpeedKmh: 5,
      targetInclinePct: 2,
      restSec: 30,
      notes: 'Caminhada leve para aquecer membros inferiores mantendo coluna neutra e passada fluida.',
    },
    {
      exerciseId: 'ex-gato-camelo',
      section: 'warmup',
      trackingMode: 'reps',
      targetSets: 1,
      targetReps: '6-8',
      restSec: 30,
      notes: 'Ciclo lento e confortável sem extremos de amplitude.',
    },
    {
      exerciseId: 'ex-mobilidade-quadril-dinamica',
      section: 'warmup',
      trackingMode: 'reps',
      targetSets: 1,
      targetReps: '8-10/lado',
      restSec: 30,
      notes: 'Lubrificar o quadril antes das cargas com apoio estável. Em seguida, fazer 1–2 séries leves de aproximação no 1º exercício principal.',
    },
  ],
};

export const COOLDOWN_TEMPLATES: Record<'upper' | 'lower', RoutineExercise[]> = {
  upper: [
    {
      exerciseId: 'ex-alongamento-peitoral',
      section: 'cooldown',
      trackingMode: 'time',
      targetSets: 1,
      targetReps: '30s/lado',
      targetDurationSec: 30,
      restSec: 15,
      notes: 'Opcional para conforto e relaxamento pós-treino: abertura suave sem girar a lombar.',
    },
    {
      exerciseId: 'ex-gato-camelo',
      section: 'cooldown',
      trackingMode: 'reps',
      targetSets: 1,
      targetReps: '6-8',
      restSec: 15,
      notes: 'Opcional para descompressão suave da coluna em amplitude confortável.',
    },
  ],
  lower: [
    {
      exerciseId: 'ex-alongamento-flexor-quadril',
      section: 'cooldown',
      trackingMode: 'time',
      targetSets: 1,
      targetReps: '30s/lado',
      targetDurationSec: 30,
      restSec: 15,
      notes: 'Opcional com retroversão pélvica suave e glúteo ativo para evitar hiperextensão lombar.',
    },
    {
      exerciseId: 'ex-alongamento-posteriores-deitado',
      section: 'cooldown',
      trackingMode: 'time',
      targetSets: 1,
      targetReps: '30s/lado',
      targetDurationSec: 30,
      restSec: 15,
      notes: 'Opcional com lombar totalmente apoiada no solo e joelho levemente destravado.',
    },
    {
      exerciseId: 'ex-alongamento-gluteo-deitado',
      section: 'cooldown',
      trackingMode: 'time',
      targetSets: 1,
      targetReps: '30s/lado',
      targetDurationSec: 30,
      restSec: 15,
      notes: 'Opcional mantendo costas e sacro firmes no solo.',
    },
  ],
};

export const INITIAL_ROUTINES: Routine[] = [
  {
    id: 'rt-treino-a',
    programId: DEFAULT_PROGRAM_ID,
    name: 'Treino A — Superiores 1',
    description: 'Torso 1: alternância empurrar/puxar para desempenho e menor fadiga articular (ombros/cotovelos).',
    order: 0,
    updatedAt: SEED_TIMESTAMP_V7,
    exercises: [
      ...WARMUP_TEMPLATES.upper.map((item) => ({ ...item })),
      {
        exerciseId: 'ex-supino-halter',
        section: 'main',
        trackingMode: 'reps',
        targetSets: 3,
        targetReps: '8-12',
        restSec: 90,
        notes: '1º (composto fresco): pés firmes no chão, lombar neutra sem arco exagerado e cotovelos a ~45° para proteger os ombros.',
      },
      {
        exerciseId: 'ex-puxada-alta',
        section: 'main',
        trackingMode: 'reps',
        targetSets: 3,
        targetReps: '8-12',
        restSec: 90,
        notes: 'Alterna para puxada vertical (dá descanso a peito/ombros/tríceps); deprimir escápulas e evitar inclinar demais o tronco.',
      },
      {
        exerciseId: 'ex-desenv-maquina',
        section: 'main',
        trackingMode: 'reps',
        targetSets: 3,
        targetReps: '8-12',
        restSec: 90,
        notes: 'Estabilidade guiada: costas apoiadas, costelas encaixadas (sem arquear a lombar) e cotovelos levemente à frente do tronco.',
      },
      {
        exerciseId: 'ex-remada-apoiada',
        section: 'main',
        trackingMode: 'reps',
        targetSets: 3,
        targetReps: '8-12',
        restSec: 90,
        notes: 'Apoie o peito no banco inclinado e puxe os halteres junto às costelas.',
      },
      {
        exerciseId: 'ex-elevacao-lateral',
        section: 'main',
        trackingMode: 'reps',
        targetSets: 3,
        targetReps: '12-15',
        restSec: 60,
        notes: 'Por último (músculo menor): fazer sentado ou com joelhos destravados no plano escapular (~30° à frente), sem impulso lombar.',
      },
      ...COOLDOWN_TEMPLATES.upper.map((item) => ({ ...item })),
    ],
  },
  {
    id: 'rt-treino-b',
    programId: DEFAULT_PROGRAM_ID,
    name: 'Treino B — Inferiores 1 + Braços',
    description: 'Limbs 1 (Torso/Limbs): ativação de core lombar, composto de pernas primeiro e braços com apoio ao final.',
    order: 1,
    updatedAt: SEED_TIMESTAMP_V7,
    exercises: [
      ...WARMUP_TEMPLATES.lower.map((item) => ({ ...item })),
      {
        exerciseId: 'ex-dead-bug',
        section: 'main',
        trackingMode: 'reps',
        targetSets: 2,
        targetReps: '10/lado',
        restSec: 45,
        notes: 'Substitui flexão lombar no banco romano: ativa o core profundo protegendo a coluna sem fadigar pernas. Manter lombar colada ao solo.',
      },
      {
        exerciseId: 'ex-leg-press',
        section: 'main',
        trackingMode: 'reps',
        targetSets: 3,
        targetReps: '10-12',
        restSec: 120,
        notes: 'Composto principal primeiro: parar a descida antes de o quadril/lombar descolar do encosto (sem butt wink) e não travar joelhos no topo.',
      },
      {
        exerciseId: 'ex-cadeira-adutora',
        section: 'main',
        trackingMode: 'reps',
        targetSets: 3,
        targetReps: '12-15',
        restSec: 60,
        notes: 'Costas totalmente apoiadas sem curvar a lombar à frente; controlar a abertura sem trancos na virilha/adutores.',
      },
      {
        exerciseId: 'ex-panturrilha-sentado',
        section: 'main',
        trackingMode: 'reps',
        targetSets: 3,
        targetReps: '12-15',
        restSec: 60,
        notes: 'No Leg Press 180° ou sentado (evita carga axial na coluna): joelhos levemente destravados e pausa de 1s no alongamento sem quicar.',
      },
      {
        exerciseId: 'ex-rosca-halter',
        section: 'main',
        trackingMode: 'reps',
        targetSets: 3,
        targetReps: '10-12',
        restSec: 60,
        notes: 'Versão estável da rosca com halteres: costas apoiadas no banco inclinado eliminam impulso lombar; cotovelos fixos.',
      },
      {
        exerciseId: 'ex-triceps-testa-halter',
        section: 'main',
        trackingMode: 'reps',
        targetSets: 3,
        targetReps: '10-12',
        restSec: 60,
        notes: 'Deitado no banco reto com pés firmes (estabilidade total da coluna); cotovelos apontados para cima sem abrir demais para poupar a junta.',
      },
      ...COOLDOWN_TEMPLATES.lower.map((item) => ({ ...item })),
    ],
  },
  {
    id: 'rt-treino-c',
    programId: DEFAULT_PROGRAM_ID,
    name: 'Treino C — Superiores 2',
    description: 'Torso 2: equilíbrio empurrar/puxar em máquinas apoiadas, sem elevação frontal redundante.',
    order: 2,
    updatedAt: SEED_TIMESTAMP_V7,
    exercises: [
      ...WARMUP_TEMPLATES.upper.map((item) => ({ ...item })),
      {
        exerciseId: 'ex-supino-maquina',
        section: 'main',
        trackingMode: 'reps',
        targetSets: 3,
        targetReps: '8-12',
        restSec: 90,
        notes: '1º (empurrão guiado): costas e escápulas firmes no encosto, ombros baixos sem projetar à frente e sem travar cotovelos.',
      },
      {
        exerciseId: 'ex-remada-convergente-unilateral',
        section: 'main',
        trackingMode: 'reps',
        targetSets: 3,
        targetReps: '10-12/lado',
        restSec: 75,
        notes: 'Alterna para puxada horizontal apoiada (protege a lombar): puxar um lado por vez sem girar o tronco, corrigindo assimetrias.',
      },
      {
        exerciseId: 'ex-crucifixo-maquina',
        section: 'main',
        trackingMode: 'reps',
        targetSets: 3,
        targetReps: '10-12',
        restSec: 75,
        notes: 'Voador peitoral com costas apoiadas; abrir apenas até amplitude confortável dos ombros (sem hiperestender a articulação).',
      },
      {
        exerciseId: 'ex-puxada-triangulo',
        section: 'main',
        trackingMode: 'reps',
        targetSets: 3,
        targetReps: '8-12',
        restSec: 90,
        notes: 'Substitui elevação frontal corda (redundante): equilibra puxadas verticais na semana com pegada neutra suave para ombros e cotovelos.',
      },
      {
        exerciseId: 'ex-voador-invertido',
        section: 'main',
        trackingMode: 'reps',
        targetSets: 3,
        targetReps: '12-15',
        restSec: 60,
        notes: 'Por último (deltoide posterior): peito apoiado e ombros baixos sem impulso; protege a estabilidade articular dos ombros.',
      },
      ...COOLDOWN_TEMPLATES.upper.map((item) => ({ ...item })),
    ],
  },
  {
    id: 'rt-treino-d',
    programId: DEFAULT_PROGRAM_ID,
    name: 'Treino D — Inferiores 2 + Braços',
    description: 'Limbs 2: completa posteriores, glúteos, estabilidade pélvica e quadríceps sem carga axial + braços suaves.',
    order: 3,
    updatedAt: SEED_TIMESTAMP_V7,
    exercises: [
      ...WARMUP_TEMPLATES.lower.map((item) => ({ ...item })),
      {
        exerciseId: 'ex-pallof-press',
        section: 'main',
        trackingMode: 'reps',
        targetSets: 2,
        targetReps: '10/lado',
        restSec: 60,
        notes: 'Ativação de core anti-rotação para estabilidade pélvica e lombar antes das pernas; manter tronco imóvel e glúteos ativos.',
      },
      {
        exerciseId: 'ex-elevacao-pelvica',
        section: 'main',
        trackingMode: 'reps',
        targetSets: 3,
        targetReps: '10-12',
        restSec: 90,
        notes: 'Composto de cadeia posterior com baixo cisalhamento lombar: subir pelve e tronco em bloco (queixo recolhido), sem hiperextender a lombar.',
      },
      {
        exerciseId: 'ex-cadeira-extensora',
        section: 'main',
        trackingMode: 'reps',
        targetSets: 3,
        targetReps: '10-15',
        restSec: 75,
        notes: '2º estímulo semanal de quadríceps sem compressão na coluna: costas e quadril firmes no banco, eixo alinhado ao joelho.',
      },
      {
        exerciseId: 'ex-cadeira-flexora',
        section: 'main',
        trackingMode: 'reps',
        targetSets: 3,
        targetReps: '10-12',
        restSec: 75,
        notes: 'Isquiotibiais com máxima estabilidade lombar (superior à mesa flexora deitada); manter lombar colada ao encosto.',
      },
      {
        exerciseId: 'ex-cadeira-abdutora',
        section: 'main',
        trackingMode: 'reps',
        targetSets: 3,
        targetReps: '12-15',
        restSec: 60,
        notes: 'Glúteo médio essencial para estabilidade pélvica e proteção lombar e dos joelhos; costas apoiadas sem curvar o tronco à frente.',
      },
      {
        exerciseId: 'ex-rosca-martelo',
        section: 'main',
        trackingMode: 'reps',
        targetSets: 2,
        targetReps: '10-12',
        restSec: 60,
        notes: '2º estímulo moderado (2 séries) em pegada neutra para poupar punhos/cotovelos; executar sentado com encosto para zerar balanço lombar.',
      },
      {
        exerciseId: 'ex-triceps-polia',
        section: 'main',
        trackingMode: 'reps',
        targetSets: 2,
        targetReps: '10-12',
        restSec: 60,
        notes: '2º estímulo moderado (2 séries) com corda em pegada neutra (menor estresse nos cotovelos); cotovelos fixos e abdômen firme.',
      },
      ...COOLDOWN_TEMPLATES.lower.map((item) => ({ ...item })),
    ],
  },
];

export type TendonBlockKey = 'A' | 'B' | 'C' | 'D';

export interface TendonBlockSuggestion {
  routineId: 'rt-treino-a' | 'rt-treino-b' | 'rt-treino-c' | 'rt-treino-d';
  label: string;
  description: string;
  exercises: RoutineExercise[];
}

export const TENDON_BLOCK_SUGGESTIONS: Record<TendonBlockKey, TendonBlockSuggestion> = {
  A: {
    routineId: 'rt-treino-a',
    label: 'Treino A — Superiores 1',
    description: 'Manguito rotador (isometria) e extensores de punho/cotovelo lateral (excêntrico).',
    exercises: [
      {
        exerciseId: 'ex-rotacao-externa-isometrica',
        section: 'main',
        trackingMode: 'time',
        targetSets: 3,
        targetReps: '45s',
        targetDurationSec: 45,
        restSec: 60,
        notes: 'Cotovelo junto às costelas a 90° e escápula encaixada; sustentar 45 s sem rodar o tronco.',
      },
      {
        exerciseId: 'ex-extensao-punho-excentrica',
        section: 'main',
        trackingMode: 'reps',
        targetSets: 3,
        targetReps: '12-15',
        tempo: '1-0-4',
        restSec: 60,
        notes: 'Auxiliar a subida se necessário e descer controlado em 4 s (cadência 1-0-4).',
      },
    ],
  },
  B: {
    routineId: 'rt-treino-b',
    label: 'Treino B — Inferiores 1 + Braços',
    description: 'Patelar (wall sit isométrico), panturrilha excêntrica e adutores (Copenhagen adaptada).',
    exercises: [
      {
        exerciseId: 'ex-wall-sit-isometrico',
        section: 'main',
        trackingMode: 'time',
        targetSets: 4,
        targetReps: '45s',
        targetDurationSec: 45,
        restSec: 120,
        notes: 'Costas apoiadas na parede, joelhos alinhados e pelve neutra durante 45 s.',
      },
      {
        exerciseId: 'ex-panturrilha-excentrica-step',
        section: 'main',
        trackingMode: 'reps',
        targetSets: 3,
        targetReps: '12-15/lado',
        tempo: '1-0-4',
        restSec: 90,
        notes: 'Subir bilateral e descer unilateral em 4 s (cadência 1-0-4) até amplitude confortável.',
      },
      {
        exerciseId: 'ex-copenhagen-adaptada',
        section: 'main',
        trackingMode: 'time',
        targetSets: 3,
        targetReps: '30s/lado',
        targetDurationSec: 30,
        restSec: 90,
        notes: 'Joelho superior apoiado em banco baixo com tronco alinhado e coluna neutra.',
      },
    ],
  },
  C: {
    routineId: 'rt-treino-c',
    label: 'Treino C — Superiores 2',
    description: 'Manguito rotador (isometria) e flexores de punho/cotovelo medial (excêntrico).',
    exercises: [
      {
        exerciseId: 'ex-rotacao-externa-isometrica',
        section: 'main',
        trackingMode: 'time',
        targetSets: 3,
        targetReps: '45s',
        targetDurationSec: 45,
        restSec: 60,
        notes: 'Cotovelo junto às costelas a 90° e escápula encaixada; sustentar 45 s sem rodar o tronco.',
      },
      {
        exerciseId: 'ex-flexao-punho-excentrica',
        section: 'main',
        trackingMode: 'reps',
        targetSets: 3,
        targetReps: '12-15',
        tempo: '1-0-4',
        restSec: 60,
        notes: 'Subir controlado e descer o punho em 4 s (cadência 1-0-4) sem trancos.',
      },
    ],
  },
  D: {
    routineId: 'rt-treino-d',
    label: 'Treino D — Inferiores 2 + Braços',
    description: 'Isquiotibiais, panturrilha sentada e tibial anterior em protocolo HSR (3-0-3).',
    exercises: [
      {
        exerciseId: 'ex-flexora-sentado-hsr',
        section: 'main',
        trackingMode: 'reps',
        targetSets: 3,
        targetReps: '12-15',
        tempo: '3-0-3',
        restSec: 120,
        notes: 'Lombar colada ao encosto; cadência 3-0-3 com progressão gradual de carga.',
      },
      {
        exerciseId: 'ex-panturrilha-sentado-hsr',
        section: 'main',
        trackingMode: 'reps',
        targetSets: 3,
        targetReps: '12-15',
        tempo: '3-0-3',
        restSec: 120,
        notes: 'Zero carga axial na coluna; cadência 3-0-3 com controle completo do arco.',
      },
      {
        exerciseId: 'ex-tibial-anterior-parede',
        section: 'main',
        trackingMode: 'reps',
        targetSets: 3,
        targetReps: '12-15',
        tempo: '3-0-3',
        restSec: 60,
        notes: 'Costas apoiadas na parede com joelhos destravados; cadência 3-0-3.',
      },
    ],
  },
};

export function appendTendonSuggestionsToRoutine(
  routine: Routine,
  suggestions: RoutineExercise[]
): { routine: Routine; addedCount: number } {
  const seenIds = new Set(routine.exercises.map((item) => item.exerciseId));
  const toAdd: RoutineExercise[] = [];

  for (const item of suggestions) {
    if (seenIds.has(item.exerciseId)) continue;
    seenIds.add(item.exerciseId);
    toAdd.push({
      ...item,
      section: item.section ?? 'main',
    });
  }

  if (toAdd.length === 0) {
    return { routine, addedCount: 0 };
  }

  const insertAt = routine.exercises.findIndex(
    (item) => (item.section ?? 'main') === 'cooldown'
  );
  const nextExercises =
    insertAt === -1
      ? [...routine.exercises, ...toAdd]
      : [
          ...routine.exercises.slice(0, insertAt),
          ...toAdd,
          ...routine.exercises.slice(insertAt),
        ];

  return {
    routine: {
      ...routine,
      exercises: nextExercises,
      updatedAt: new Date().toISOString(),
    },
    addedCount: toAdd.length,
  };
}

// Meta diária padrão (editável em Nutrição → Metas).
// 115 g P (460 kcal) + 80 g G (720 kcal, ~25%) + 430 g C (1720 kcal) = 2900 kcal.
export const INITIAL_GOAL: NutritionGoal = {
  id: 'default',
  calories: 2900,
  protein: 115,
  carbs: 430,
  fat: 80,
  waterMl: 2500,
  updatedAt: SEED_TIMESTAMP_V10,
};

/** Meta padrão das versões ≤ 9; usada para migrar apenas metas não editadas. */
const LEGACY_GOAL_V1 = { calories: 2200, protein: 150, carbs: 240, fat: 70 };

async function upgradeUntouchedDefaultGoal(db: GymLogDB): Promise<void> {
  const current = await db.nutritionGoals.get('default');
  if (!current) {
    await db.nutritionGoals.put(INITIAL_GOAL);
    return;
  }
  const isUntouchedLegacy =
    current.updatedAt === SEED_TIMESTAMP_V1 &&
    current.calories === LEGACY_GOAL_V1.calories &&
    current.protein === LEGACY_GOAL_V1.protein &&
    current.carbs === LEGACY_GOAL_V1.carbs &&
    current.fat === LEGACY_GOAL_V1.fat;
  if (isUntouchedLegacy) {
    await db.nutritionGoals.put({ ...INITIAL_GOAL, waterMl: current.waterMl });
  }
}

async function upsertMissingCatalogExercises(db: GymLogDB, upgradeLegacy = true): Promise<void> {
  const existingExercises = await db.exercises.toArray();
  const existingById = new Map(existingExercises.map((ex) => [ex.id, ex]));
  const toPut: Exercise[] = [];

  for (const catalogEx of INITIAL_EXERCISES) {
    const existing = existingById.get(catalogEx.id);
    if (!existing) {
      toPut.push(catalogEx);
      continue;
    }

    if (catalogEx.id === 'ex-remada-apoiada' && !existing.isCustom) {
      toPut.push({
        ...existing,
        name: existing.name === 'Remada Apoiada no Peito' ? catalogEx.name : existing.name,
        equipment: existing.equipment === 'Máquina' ? catalogEx.equipment : existing.equipment,
        notes: existing.notes === 'Peito firme no apoio elimina cisalhamento lombar; puxar cotovelos sem encolher ombros.' ? catalogEx.notes : existing.notes,
      });
      continue;
    }

    const isUntouchedSeedExercise =
      upgradeLegacy && !existing.isCustom &&
      existing.createdAt === SEED_TIMESTAMP_V1 &&
      (existing.notes !== catalogEx.notes || existing.name !== catalogEx.name);

    if (isUntouchedSeedExercise) {
      toPut.push(catalogEx);
      continue;
    }

    if (
      !existing.isCustom &&
      catalogEx.trackingMode &&
      (!existing.trackingMode || existing.trackingMode === 'reps') &&
      catalogEx.trackingMode !== 'reps'
    ) {
      toPut.push({ ...existing, trackingMode: catalogEx.trackingMode });
    }
  }

  if (toPut.length > 0) {
    await db.exercises.bulkPut(toPut);
  }
}

async function upsertCatalogFoods(db: GymLogDB): Promise<{ added: number; enriched: number }> {
  const existingFoods = await db.foods.toArray();
  const existingById = new Map(existingFoods.map((item) => [item.id, item]));
  const toPut: FoodItem[] = [];
  let added = 0;
  let enriched = 0;

  for (const catalogFood of INITIAL_FOODS) {
    const existing = existingById.get(catalogFood.id);
    if (!existing) {
      toPut.push(catalogFood);
      added += 1;
      continue;
    }

    const isUntouchedSeedItem =
      !existing.isCustom &&
      existing.createdAt === SEED_TIMESTAMP_V1 &&
      (!existing.category || !existing.source);

    if (isUntouchedSeedItem) {
      toPut.push(catalogFood);
      enriched += 1;
    }
  }

  if (toPut.length > 0) {
    await db.foods.bulkPut(toPut);
  }

  return { added, enriched };
}

async function ensureRoutineProgramLinksAndActive(db: GymLogDB): Promise<void> {
  const [programs, routines] = await Promise.all([
    db.programs.toArray(),
    db.routines.toArray(),
  ]);

  let currentPrograms = programs;
  const routinesMissingProgram = routines.filter((r) => !r.programId);

  if (routinesMissingProgram.length > 0 && currentPrograms.length === 0) {
    await db.programs.put(INITIAL_PROGRAM);
    currentPrograms = [INITIAL_PROGRAM];
  }

  const nonArchivedSorted = currentPrograms
    .filter((p) => !p.isArchived)
    .sort((a, b) => a.createdAt.localeCompare(b.createdAt) || a.id.localeCompare(b.id));

  const activeNonArchived = nonArchivedSorted.find((p) => p.isActive);
  if (!activeNonArchived && nonArchivedSorted.length > 0) {
    const promoted: WorkoutProgram = {
      ...nonArchivedSorted[0],
      isActive: true,
      updatedAt: new Date().toISOString(),
    };
    await db.programs.put(promoted);
    currentPrograms = currentPrograms.map((p) => (p.id === promoted.id ? promoted : p));
  }

  if (routinesMissingProgram.length > 0) {
    const targetProgramId =
      currentPrograms.find((p) => !p.isArchived && p.isActive)?.id ??
      nonArchivedSorted[0]?.id ??
      currentPrograms[0]?.id;

    if (targetProgramId) {
      await db.routines.bulkPut(
        routinesMissingProgram.map((rt) => ({
          ...rt,
          programId: targetProgramId,
        }))
      );
    }
  }
}

export async function ensureInitialSeed(db: GymLogDB): Promise<void> {
  const seeded = await db.appMeta.get('seeded');
  const seedVersion = await db.appMeta.get('seedVersion');
  if (seeded?.value === 'true' && seedVersion?.value === CURRENT_SEED_VERSION) {
    return;
  }

  await db.transaction(
    'rw',
    [db.programs, db.exercises, db.routines, db.foods, db.nutritionGoals, db.appMeta],
    async () => {
      const seededAgain = await db.appMeta.get('seeded');
      const versionAgain = await db.appMeta.get('seedVersion');
      if (seededAgain?.value === 'true' && versionAgain?.value === CURRENT_SEED_VERSION) {
        return;
      }

      if (seededAgain?.value !== 'true') {
        if ((await db.exercises.count()) === 0) {
          await db.exercises.bulkPut(INITIAL_EXERCISES);
        }

        const [programCount, routineCount] = await Promise.all([
          db.programs.count(),
          db.routines.count(),
        ]);

        if (programCount === 0 && routineCount === 0) {
          await db.programs.put(INITIAL_PROGRAM);
          await db.routines.bulkPut(INITIAL_ROUTINES);
        } else {
          await ensureRoutineProgramLinksAndActive(db);
        }

        if ((await db.foods.count()) === 0) {
          await db.foods.bulkPut(INITIAL_FOODS);
        }
        if ((await db.nutritionGoals.count()) === 0) {
          await db.nutritionGoals.put(INITIAL_GOAL);
        }
      } else {
        // Atualização automática de catálogos e rotinas padrão intocadas (v1..v9 -> v10) sem apagar edições
        const isPreV4 = !['4', '5', '6', '7', '8', '9'].includes(versionAgain?.value ?? '');
        await upsertMissingCatalogExercises(db, isPreV4);
        if (isPreV4) {
          await upsertCatalogFoods(db);
        }

        const currentRoutines = await db.routines.toArray();
        for (const routine of currentRoutines) {
          const entry = routine.exercises.find(
            (e) =>
              e.exerciseId === 'ex-remada-apoiada' &&
              e.notes ===
                'Remada máquina aberta com peito apoiado: zero cisalhamento lombar; retrair escápulas sem encolher ombros.'
          );
          if (entry) {
            entry.notes =
              'Apoie o peito no banco inclinado e puxe os halteres junto às costelas.';
            await db.routines.put(routine);
          }
        }

        const currentPrograms = await db.programs.toArray();
        const canReplaceUntouchedDefaults =
          currentPrograms.length <= 1 &&
          currentPrograms.every((p) => p.id === DEFAULT_PROGRAM_ID);

        if (canReplaceUntouchedDefaults) {
          const isUntouchedV1Default =
            currentRoutines.length === 2 &&
            currentRoutines.every(
              (r) =>
                (r.id === 'rt-treino-a' || r.id === 'rt-treino-b') &&
                r.updatedAt === SEED_TIMESTAMP_V1
            );
          const isUntouchedV2V3Default =
            currentRoutines.length === 4 &&
            currentRoutines.every(
              (r) =>
                (r.id === 'rt-treino-a' ||
                  r.id === 'rt-treino-b' ||
                  r.id === 'rt-treino-c' ||
                  r.id === 'rt-treino-d') &&
                r.updatedAt === SEED_TIMESTAMP_V1
            );
          const isUntouchedV4V6Default =
            currentRoutines.length === 4 &&
            currentRoutines.every(
              (r) =>
                (r.id === 'rt-treino-a' ||
                  r.id === 'rt-treino-b' ||
                  r.id === 'rt-treino-c' ||
                  r.id === 'rt-treino-d') &&
                r.updatedAt === SEED_TIMESTAMP_V4
            );

          if (isUntouchedV1Default || isUntouchedV2V3Default || isUntouchedV4V6Default) {
            if (currentPrograms.length === 0) {
              await db.programs.put(INITIAL_PROGRAM);
            }
            await db.routines.bulkDelete(currentRoutines.map((r) => r.id));
            await db.routines.bulkPut(INITIAL_ROUTINES);
          }
        }

        await ensureRoutineProgramLinksAndActive(db);
        await upgradeUntouchedDefaultGoal(db);
      }

      await db.appMeta.put({ key: 'seeded', value: 'true' });
      await db.appMeta.put({ key: 'seedVersion', value: CURRENT_SEED_VERSION });
    }
  );
}

export async function syncFoodCatalog(
  db: GymLogDB
): Promise<{ added: number; enriched: number }> {
  return db.transaction('rw', [db.foods, db.appMeta], async () => {
    const result = await upsertCatalogFoods(db);
    await db.appMeta.put({ key: 'seeded', value: 'true' });
    await db.appMeta.put({ key: 'seedVersion', value: CURRENT_SEED_VERSION });
    return result;
  });
}

export async function applyStarterRoutinesABCD(db: GymLogDB): Promise<void> {
  await db.transaction(
    'rw',
    [db.programs, db.exercises, db.routines, db.appMeta],
    async () => {
      await upsertMissingCatalogExercises(db);

      const now = new Date().toISOString();
      const allPrograms = await db.programs.toArray();
      const existingDefault = allPrograms.find((p) => p.id === DEFAULT_PROGRAM_ID);

      const programsToPut: WorkoutProgram[] = allPrograms
        .filter((p) => p.id !== DEFAULT_PROGRAM_ID && p.isActive)
        .map((p) => ({ ...p, isActive: false, updatedAt: now }));

      programsToPut.push(
        existingDefault
          ? {
              ...existingDefault,
              isArchived: false,
              isActive: true,
              updatedAt: now,
            }
          : {
              ...INITIAL_PROGRAM,
              isArchived: false,
              isActive: true,
              createdAt: now,
              updatedAt: now,
            }
      );

      await db.programs.bulkPut(programsToPut);

      const allRoutines = await db.routines.toArray();
      const routineIdsToDelete = allRoutines
        .filter((r) => !r.programId || r.programId === DEFAULT_PROGRAM_ID)
        .map((r) => r.id);
      if (routineIdsToDelete.length > 0) {
        await db.routines.bulkDelete(routineIdsToDelete);
      }

      await db.routines.bulkPut(INITIAL_ROUTINES);
      await db.appMeta.put({ key: 'seeded', value: 'true' });
      await db.appMeta.put({ key: 'seedVersion', value: CURRENT_SEED_VERSION });
    }
  );
}

export async function resetDatabase(db: GymLogDB, withSeed: boolean): Promise<void> {
  await db.transaction(
    'rw',
    [
      db.programs,
      db.exercises,
      db.routines,
      db.workoutSessions,
      db.foods,
      db.mealEntries,
      db.nutritionGoals,
      db.dailyCheckins,
      db.appMeta,
    ],
    async () => {
      await Promise.all([
        db.programs.clear(),
        db.exercises.clear(),
        db.routines.clear(),
        db.workoutSessions.clear(),
        db.foods.clear(),
        db.mealEntries.clear(),
        db.nutritionGoals.clear(),
        db.dailyCheckins.clear(),
        db.appMeta.clear(),
      ]);

      if (withSeed) {
        await db.programs.put(INITIAL_PROGRAM);
        await db.exercises.bulkPut(INITIAL_EXERCISES);
        await db.routines.bulkPut(INITIAL_ROUTINES);
        await db.foods.bulkPut(INITIAL_FOODS);
        await db.nutritionGoals.put(INITIAL_GOAL);
      } else {
        await db.nutritionGoals.put(INITIAL_GOAL);
      }
      await db.appMeta.put({ key: 'seeded', value: 'true' });
      await db.appMeta.put({ key: 'seedVersion', value: CURRENT_SEED_VERSION });
    }
  );
}
