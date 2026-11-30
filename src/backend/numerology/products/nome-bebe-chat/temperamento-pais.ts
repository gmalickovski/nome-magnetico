/**
 * Textos de temperamento para os pais (DEV-359): arquétipo (número de Expressão), arcano regente
 * (ponta do Triângulo da Vida, de 1 a 9), primeira impressão (Impressão) e qualidades por número.
 *
 * Os textos adultos de `arcanos.ts` e `archetypes.ts` não vão para o manual do bebê: aqui eles são
 * reescritos como tendências para observar, sem destino fechado, saúde ou promessa.
 */

import { chaveNumeroBebe, chaveSimplesBebe } from './textos-pais';

/** Qualidade de cada número, em linguagem de pais. */
export const QUALIDADE_NUMERO_BEBE: Record<number, string> = {
  1: 'iniciativa e coragem para tentar',
  2: 'parceria e escuta gentil',
  3: 'alegria e expressão',
  4: 'organização e passos seguros',
  5: 'curiosidade e movimento',
  6: 'cuidado e laços de família',
  7: 'calma e olhar atento',
  8: 'confiança e realização',
  9: 'generosidade e imaginação',
  11: 'sensibilidade e inspiração',
  22: 'sonhos grandes com pé no chão',
};

export interface LeituraTemperamento {
  temperamento: string;
  comoApoiar: string;
}

/**
 * Lado emocional do arcano regente, na leitura simbólica. Baseado nos temas de `arcanos.ts`
 * (material do curso); fontes, limites e tabela de origem em
 * `docs/architecture/dev-359-arcanos-leitura-emocional.md`. Não é diagnóstico nem previsão.
 */
export interface LeituraEmocionalArcano {
  /** Tema emocional em poucas palavras. */
  tema: string;
  ladoEmocional: string;
  /** Vem do "desafio" do arcano, em linguagem de pais. */
  observar: string;
  comoAcolher: string;
  /** "do Mago", "da Papisa": para frases que citam o arcano. */
  artigo: string;
  /** O dom do arcano, no singular, para cruzar com os números. */
  dom: string;
  /** O que não se perde de vista ao somar outro número. */
  base: string;
}

/** Arcano regente do Triângulo da Vida (1 a 9). `{nome}` é o primeiro nome do bebê. */
export const ARCANO_BEBE: Record<number, LeituraEmocionalArcano> = {
  1: {
    tema: 'Coragem para começar',
    ladoEmocional:
      'O Mago é o primeiro arcano: fala de começo, de talentos que ainda vão se revelar e da intuição como guia. No nome de {nome}, ele sugere um coração que se anima diante do novo e que vai se conhecendo ao tentar. Cada descoberta pode ser uma pequena jornada, que ganha força quando existe confiança.',
    observar: 'Os momentos em que a vontade trava antes de tentar, ou em que fica difícil aceitar uma orientação.',
    comoAcolher: 'Convidem a tentar sem cobrar acerto. Mostrem que pedir ajuda não diminui a coragem.',
    artigo: 'do Mago',
    dom: 'a coragem de começar',
    base: 'a escuta da própria intuição',
  },
  2: {
    tema: 'Sentir antes de explicar',
    ladoEmocional:
      'A Papisa fala da intuição que guia o pensamento e da imaginação que nasce do coração, com paciência, amor e persistência. No nome de {nome}, ela sugere uma sensibilidade que percebe muito antes de saber dizer. O que é sentido amadurece em silêncio e aparece quando há calma e carinho.',
    observar: 'Os momentos de se fechar e guardar o que sente.',
    comoAcolher: 'Esperem o tempo de falar e ofereçam presença calma. Desenhos e histórias ajudam o sentimento a aparecer.',
    artigo: 'da Papisa',
    dom: 'a percepção sensível',
    base: 'o tempo calmo de sentir',
  },
  3: {
    tema: 'Afeto que cria e compartilha',
    ladoEmocional:
      'A Imperatriz fala de gosto pelo convívio, de criação que se multiplica e de firmeza no que se deseja, com vontade e confiança. No nome de {nome}, ela sugere um afeto que se mostra fazendo: inventando, dividindo, dando vida a coisas novas. A alegria tende a crescer quando existe alguém para receber o que foi criado.',
    observar: 'Os momentos de muita coisa ao mesmo tempo, em que a energia se espalha e nada chega ao fim.',
    comoAcolher: 'Participem das criações e conversem sobre o que elas expressam. Ajudem a terminar uma antes de começar outra.',
    artigo: 'da Imperatriz',
    dom: 'o afeto que cria',
    base: 'a firmeza de levar até o fim',
  },
  4: {
    tema: 'Segurança na verdade',
    ladoEmocional:
      'O Imperador fala de uma força que não precisa se impor, porque vem da verdade, da honestidade e do lado humano. No nome de {nome}, ele sugere um coração que se sente bem em terreno firme, com palavras que se cumprem. Dessa segurança pode nascer um jeito de conduzir que respeita os outros.',
    observar: 'Os momentos de insistir em mandar ou de sofrer quando algo muda.',
    comoAcolher: 'Sejam constantes e verdadeiros nos combinados. Avisem as mudanças e mostrem que há mais de um jeito certo.',
    artigo: 'do Imperador',
    dom: 'a segurança que nasce da verdade',
    base: 'os combinados claros e cumpridos',
  },
  5: {
    tema: 'Dar medida ao que sente',
    ladoEmocional:
      'O Papa fala da busca por um saber que eleva e do equilíbrio que vem de dar medida aos impulsos, os do sentimento, do pensamento e do corpo. No nome de {nome}, ele sugere alguém que se acalma quando entende o que está sentindo. Perguntas, exemplos e histórias com sentido podem ser um porto seguro.',
    observar: 'Os momentos de achar que só existe uma resposta e estranhar o que é diferente.',
    comoAcolher: 'Deem nome aos sentimentos em voz alta e mostrem, pelo exemplo, como esperar a emoção baixar.',
    artigo: 'do Papa',
    dom: 'a vontade de entender o que sente',
    base: 'a abertura para outras respostas',
  },
  6: {
    tema: 'Vínculos e escolhas do coração',
    ladoEmocional:
      'Os Enamorados falam de livre escolha e do desejo de um amor dedicado, com as dúvidas que ele traz. Cada escolha pede o seu tempo. No nome de {nome}, eles sugerem laços sentidos com intensidade e decisões que passam pelo coração. Aprender a escolher com calma é parte bonita desse caminho.',
    observar: 'Os momentos de indecisão ou de escolher só pela vontade do instante.',
    comoAcolher: 'Ofereçam pequenas escolhas e conversem sobre o que veio depois. Mostrem que o carinho continua mesmo quando a resposta é não.',
    artigo: 'dos Enamorados',
    dom: 'o coração que se liga com intensidade',
    base: 'o tempo para escolher com calma',
  },
  7: {
    tema: 'Força para seguir',
    ladoEmocional:
      'O Carro fala de uma nova direção, de conquista e do autoconhecimento que liga o que se vive por dentro ao que se faz por fora, sempre com humildade. No nome de {nome}, ele sugere um coração com vontade de avançar e de ver até onde consegue ir. A vitória fica mais leve quando vem junto da gentileza.',
    observar: 'Os momentos de querer vencer sempre ou de se irritar quando não consegue.',
    comoAcolher: 'Celebrem o esforço, não só a vitória. Mostrem que perder, descansar e tentar de novo fazem parte do caminho.',
    artigo: 'do Carro',
    dom: 'a determinação de seguir em frente',
    base: 'a humildade de aprender no caminho',
  },
  8: {
    tema: 'Senso do que é justo',
    ladoEmocional:
      'A Justiça fala de escolhas e de suas consequências, do equilíbrio entre forças opostas e do compromisso com a verdade. No nome de {nome}, ela sugere um coração atento ao que é certo e ao que não é, que se sente em paz quando as coisas são equilibradas. A integridade pode ser um de seus jeitos de amar.',
    observar: 'Os momentos de julgar com dureza a si ou aos outros.',
    comoAcolher: 'Cumpram o prometido e expliquem o porquê das regras. Ensinem que errar tem conserto.',
    artigo: 'da Justiça',
    dom: 'o senso do que é justo',
    base: 'a gentileza com os erros',
  },
  9: {
    tema: 'Mundo interior',
    ladoEmocional:
      'O Eremita leva uma luz para dentro: fala de prudência, de se conhecer e da ideia de que somos o que guardamos no coração. No nome de {nome}, ele sugere um mundo interior rico, com momentos próprios de silêncio e descoberta. Desse recolhimento podem vir um olhar sábio e um carinho sincero.',
    observar: 'Os momentos em que o recolhimento vira isolamento ou falta de ânimo para participar.',
    comoAcolher: 'Respeitem o tempo de sossego e façam convites sem pressão. Se o isolamento preocupar, conversem com um profissional de saúde.',
    artigo: 'do Eremita',
    dom: 'a riqueza do mundo interior',
    base: 'o convite gentil para participar',
  },
};

/** Significado de cada número na leitura ao lado do arcano. */
export const SIGNIFICADO_NUMERO_BEBE: Record<number, { fala: string; tempero: string; gesto: string }> = {
  1: { fala: 'começo, iniciativa e vontade própria', tempero: 'iniciativa para tentar do próprio jeito', gesto: 'deem espaço para tentar' },
  2: { fala: 'parceria, delicadeza e escuta', tempero: 'delicadeza para sentir o outro', gesto: 'façam as descobertas em companhia' },
  3: { fala: 'alegria, comunicação e criatividade', tempero: 'leveza para se expressar', gesto: 'abram lugar para conversa, música e desenho' },
  4: { fala: 'ordem, paciência e construção passo a passo', tempero: 'paciência para construir passo a passo', gesto: 'mantenham uma rotina que dê chão' },
  5: { fala: 'curiosidade, movimento e liberdade para descobrir', tempero: 'curiosidade para explorar', gesto: 'ofereçam novidades com segurança' },
  6: { fala: 'cuidado, harmonia e laços de família', tempero: 'um jeito amoroso de cuidar', gesto: 'incluam nos pequenos cuidados da casa' },
  7: { fala: 'observação, reflexão e vontade de entender o porquê', tempero: 'um olhar atento que quer entender', gesto: 'deem tempo para observar e perguntar' },
  8: { fala: 'confiança, organização e vontade de realizar', tempero: 'confiança para realizar', gesto: 'celebrem cada conquista sem pressa por resultado' },
  9: { fala: 'generosidade, imaginação e olhar para todos', tempero: 'generosidade e imaginação', gesto: 'conversem sobre partilha e sobre cuidar também de si' },
  11: { fala: 'intuição e inspiração em intensidade maior, como número mestre', tempero: 'intuição e inspiração', gesto: 'cuidem de momentos calmos para recarregar' },
  22: { fala: 'sonhos grandes com senso prático, como número mestre', tempero: 'imaginação grande com pé no chão', gesto: 'dividam os sonhos em passos pequenos' },
};

export interface ArquetipoBebe extends LeituraTemperamento {
  nome: string;
  /** Uma frase-imagem do arquétipo, para a família. */
  imagem: string;
  /** Como tende a aparecer quando está bem acolhido. */
  floresce: string[];
  /** O que pede um olhar carinhoso. */
  carinho: string[];
  /** Brincadeiras que conversam com esse jeito. */
  brincar: string;
}

export const EXTRA_ARQUETIPO_BEBE: Record<number, Pick<ArquetipoBebe, 'imagem' | 'floresce' | 'carinho' | 'brincar'>> = {
  1: { imagem: 'O pequeno pioneiro, que quer abrir o caminho.', floresce: ['Coragem para experimentar', 'Vontade de fazer sozinho', 'Energia para começar'], carinho: ['Frustração quando não consegue de primeira', 'Dificuldade de esperar a vez'], brincar: 'Circuitos, desafios curtos e brincadeiras em que pode conduzir.' },
  2: { imagem: 'O coração atento, que sente o clima de quem está perto.', floresce: ['Gentileza com os outros', 'Prazer em brincar junto', 'Escuta atenta'], carinho: ['Engolir a própria vontade para agradar', 'Sofrer com conflitos em casa'], brincar: 'Jogos de cooperação, cuidar de bonecos e histórias lidas juntos.' },
  3: { imagem: 'O pequeno artista, que transforma o dia em história.', floresce: ['Imaginação solta', 'Alegria contagiante', 'Gosto por música, desenho e conversa'], carinho: ['Começar muitas coisas e terminar poucas', 'Precisar de plateia para se sentir bem'], brincar: 'Faz de conta, fantoches, tintas e cantigas.' },
  4: { imagem: 'O construtor paciente, que gosta de ver as coisas tomarem forma.', floresce: ['Capricho no que faz', 'Gosto por rotina e combinados', 'Persistência'], carinho: ['Ansiedade com mudanças de surpresa', 'Rigidez quando algo sai do plano'], brincar: 'Blocos de montar, quebra-cabeças e pequenas tarefas da casa.' },
  5: { imagem: 'O explorador curioso, de olhos abertos para o mundo.', floresce: ['Curiosidade sem fim', 'Facilidade com o novo', 'Bom humor em movimento'], carinho: ['Agitação quando fica muito tempo parado', 'Dificuldade com limites'], brincar: 'Passeios ao ar livre, caça ao tesouro e jogos de movimento.' },
  6: { imagem: 'O coração da casa, que gosta de ver todos bem.', floresce: ['Carinho com quem ama', 'Atenção ao que é bonito', 'Vontade de ajudar'], carinho: ['Querer agradar a todos', 'Tristeza com brigas ou com algo fora do lugar'], brincar: 'Casinha, cozinhar juntos, cuidar de plantas e bichinhos.' },
  7: { imagem: 'O pequeno pensador, que quer entender o porquê de tudo.', floresce: ['Observação atenta', 'Perguntas profundas', 'Concentração no que gosta'], carinho: ['Recolher-se quando há muita gente', 'Guardar o que sente'], brincar: 'Livros, experiências simples, natureza e silêncio para explorar.' },
  8: { imagem: 'O pequeno líder, que gosta de organizar a brincadeira.', floresce: ['Segurança no que quer', 'Senso de justiça', 'Vontade de realizar'], carinho: ['Querer sempre decidir', 'Dificuldade de perder'], brincar: 'Jogos com regras, montar projetos e responsabilidades pequenas.' },
  9: { imagem: 'O coração grande, tocado pelo que acontece com os outros.', floresce: ['Generosidade', 'Imaginação ampla', 'Empatia com pessoas e bichos'], carinho: ['Absorver a tristeza dos outros', 'Esquecer de cuidar de si'], brincar: 'Histórias de outros lugares, arte e gestos de partilha.' },
  11: { imagem: 'A pequena antena, que percebe o que ninguém disse.', floresce: ['Intuição forte', 'Sensibilidade artística', 'Inspirar quem está perto'], carinho: ['Cansaço com barulho e excesso de estímulo', 'Emoções muito intensas'], brincar: 'Música suave, desenho livre e momentos calmos a dois.' },
  22: { imagem: 'O pequeno arquiteto, que sonha grande e quer construir.', floresce: ['Ideias grandes', 'Jeito prático para realizar', 'Gosto por projetos'], carinho: ['Cobrar demais de si', 'Frustração quando o sonho é maior que o passo'], brincar: 'Construções grandes em etapas, maquetes e projetos em família.' },
};

/** Arquétipo do nome (número de Expressão). */
export const ARQUETIPO_BEBE: Record<number, Pick<ArquetipoBebe, 'nome' | 'temperamento' | 'comoApoiar'>> = {
  1: { nome: 'O Herói', temperamento: 'Jeito corajoso e decidido, que gosta de ser o primeiro a experimentar.', comoApoiar: 'Valorizem a coragem e mostrem que pedir ajuda também é força.' },
  2: { nome: 'O Cuidador', temperamento: 'Jeito gentil e cooperativo, que se sente bem perto de quem ama.', comoApoiar: 'Mostrem que as próprias vontades também contam, não só as dos outros.' },
  3: { nome: 'O Criador', temperamento: 'Jeito expressivo e imaginativo, que transforma o dia em brincadeira, música ou história.', comoApoiar: 'Elogiem a criação em si e deixem a bagunça criativa ter lugar e hora.' },
  4: { nome: 'O Construtor', temperamento: 'Jeito paciente e cuidadoso, que gosta de montar as coisas passo a passo.', comoApoiar: 'Proponham pequenos projetos em família e celebrem cada etapa pronta.' },
  5: { nome: 'O Explorador', temperamento: 'Jeito curioso e animado, que quer conhecer lugares, pessoas e novidades.', comoApoiar: 'Ofereçam descobertas com segurança e uma base de rotina para onde voltar.' },
  6: { nome: 'O Amoroso', temperamento: 'Jeito carinhoso, atento à beleza e ao bem-estar de quem está por perto.', comoApoiar: 'Retribuam o cuidado e lembrem que não é preciso agradar a todos.' },
  7: { nome: 'O Sábio', temperamento: 'Jeito observador e pensativo, que prefere entender antes de agir.', comoApoiar: 'Deem tempo para as perguntas e ofereçam livros, natureza e silêncio para explorar.' },
  8: { nome: 'O Governante', temperamento: 'Jeito seguro e organizado, com vontade de conduzir as brincadeiras.', comoApoiar: 'Incentivem a liderança que escuta e divide a vez.' },
  9: { nome: 'O Humanista', temperamento: 'Jeito generoso e sonhador, tocado pelo que acontece com os outros.', comoApoiar: 'Acolham a sensibilidade e ensinem que cuidar de si vem junto.' },
  11: { nome: 'O Mensageiro', temperamento: 'Jeito intuitivo e luminoso, que sente tudo com intensidade e inspira quem convive.', comoApoiar: 'Ofereçam ambiente calmo para recarregar e ouçam as ideias com atenção.' },
  22: { nome: 'O Arquiteto', temperamento: 'Jeito que une imaginação grande e senso prático para fazer acontecer.', comoApoiar: 'Ajudem a dividir os sonhos em passos pequenos, sem cobrar grandeza.' },
};

export function arquetipoBebe(expressao: number): ArquetipoBebe {
  const chave = ARQUETIPO_BEBE[chaveNumeroBebe(expressao)] ? chaveNumeroBebe(expressao) : chaveSimplesBebe(expressao);
  return { ...ARQUETIPO_BEBE[chave]!, ...EXTRA_ARQUETIPO_BEBE[chave]! };
}

export type PontaNumero = 'motivacao' | 'impressao' | 'expressao' | 'destino' | 'missao';

/** O que cada número descreve, na ordem em que o manual lê o arcano: de dentro para fora. */
const PONTAS_DO_ARCANO: Array<{ chave: PontaNumero; titulo: string; descreve: string; destaque: string }> = [
  {
    chave: 'motivacao',
    titulo: 'Por dentro · Motivação',
    descreve: 'A numerologia liga a Motivação à vida íntima e afetiva, ao que move por dentro.',
    destaque: 'no mundo de dentro',
  },
  {
    chave: 'impressao',
    titulo: 'Por fora · Impressão',
    descreve: 'A Impressão fala de como os outros tendem a perceber.',
    destaque: 'já na primeira impressão',
  },
  {
    chave: 'expressao',
    titulo: 'No jeito de agir · Expressão',
    descreve: 'A Expressão fala do jeito de agir e de conviver.',
    destaque: 'no jeito de agir',
  },
  {
    chave: 'destino',
    titulo: 'No caminho · Destino',
    descreve: 'O Destino vem da data de nascimento e fala do caminho.',
    destaque: 'no caminho de vida',
  },
  {
    chave: 'missao',
    titulo: 'Nos talentos · Missão',
    descreve: 'A Missão une Destino e Expressão e fala dos talentos.',
    destaque: 'nos talentos',
  },
];

export interface ConexaoArcanoNumero {
  chave: PontaNumero;
  titulo: string;
  numero: number;
  /** O número da ponta é o mesmo do arcano. */
  repete: boolean;
  texto: string;
}

/**
 * Cruza o arcano regente (1 a 9) com os cinco números do bebê: o significado de cada número, no seu
 * lugar do mapa, lido junto do sentido do arcano. A leitura afetiva parte da Motivação. Regra
 * editorial descrita em `docs/architecture/dev-359-arcanos-leitura-emocional.md`.
 */
export function conexoesArcanoNumeros(
  input: { primeiroNome: string; arcano: number } & Record<PontaNumero, number>,
): ConexaoArcanoNumero[] {
  const arcano = ARCANO_BEBE[input.arcano];
  if (!arcano) return [];
  // Número que volta em outra ponta não repete a mesma explicação: aponta para a primeira.
  const jaExplicado = new Map<number, string>();
  return PONTAS_DO_ARCANO.map((p) => {
    const numero = input[p.chave];
    const chave = chaveNumeroBebe(numero);
    const repete = chave === input.arcano;
    const s = SIGNIFICADO_NUMERO_BEBE[chave] ?? SIGNIFICADO_NUMERO_BEBE[chaveSimplesBebe(numero)]!;
    const ponte = repete
      ? `É o mesmo número ${arcano.artigo}: ${arcano.dom} ganha força em dobro ${p.destaque}.`
      : `Ao lado ${arcano.artigo}, ${arcano.dom} ganha ${s.tempero}.`;
    const antes = jaExplicado.get(chave);
    if (!antes) jaExplicado.set(chave, p.titulo.split(' · ')[1]!);
    return {
      chave: p.chave,
      titulo: `${p.titulo} ${numero}`,
      numero,
      repete,
      texto: antes
        ? `${p.descreve} O ${chave} aparece de novo, como na ${antes}: o que foi dito ali também se mostra ${p.destaque}.`
        : `${p.descreve} O ${chave} fala de ${s.fala}. ${ponte} Na prática, ${s.gesto}, sem perder de vista ${arcano.base}.`,
    };
  });
}

/** Texto do arcano com o primeiro nome do bebê. */
export function textoArcanoBebe(texto: string, primeiroNome: string): string {
  return texto.replace(/\{nome\}/g, primeiroNome);
}

/** Primeira impressão (Impressão, sempre de 1 a 9). */
export const IMPRESSAO_BEBE: Record<number, { texto: string; dica: string }> = {
  1: { texto: 'À primeira vista, tende a mostrar presença, decisão e vontade própria.', dica: 'Dica: apresentem a pessoas novas sem pressa de mostrar desenvoltura.' },
  2: { texto: 'À primeira vista, tende a passar doçura e reserva, observando antes de se aproximar.', dica: 'Dica: fiquem por perto nos primeiros minutos em lugares novos.' },
  3: { texto: 'À primeira vista, tende a passar alegria e comunicação, chamando sorrisos.', dica: 'Dica: aproveitem a simpatia sem transformar em apresentação obrigatória.' },
  4: { texto: 'À primeira vista, tende a passar tranquilidade e atenção, com um ar sério.', dica: 'Dica: expliquem aos outros que cada um se solta no próprio tempo.' },
  5: { texto: 'À primeira vista, tende a passar esperteza e agito, olhando para tudo.', dica: 'Dica: em visitas, levem algo para explorar com as mãos.' },
  6: { texto: 'À primeira vista, tende a passar carinho e acolhimento, com atenção a quem está perto.', dica: 'Dica: respeitem quando não quiser colo ou abraço de outras pessoas.' },
  7: { texto: 'À primeira vista, tende a passar discrição, com olhar observador e pensativo.', dica: 'Dica: não forcem a conversa; o interesse aparece quando há confiança.' },
  8: { texto: 'À primeira vista, tende a passar firmeza e segurança sobre o que quer.', dica: 'Dica: ofereçam escolhas para a firmeza virar cooperação.' },
  9: { texto: 'À primeira vista, tende a passar um ar sonhador e afetuoso, de abertura a todos.', dica: 'Dica: conversem sobre limites com gentileza ao longo do crescimento.' },
};

/**
 * Um segundo parágrafo por número para os cards dos cinco números do manual do bebê (DEV-359):
 * como a qualidade costuma aparecer na infância e o que a família pode observar. Leitura simbólica.
 */
export const NUMERO_NA_INFANCIA: Record<number, { infancia: string; familia: string }> = {
  1: { infancia: 'Na infância, o 1 costuma aparecer na vontade de fazer sozinho, de escolher e de ser o primeiro a tentar.', familia: 'A família ajuda quando dá espaço para a iniciativa e ensina, com calma, que esperar a vez também faz parte.' },
  2: { infancia: 'Na infância, o 2 costuma aparecer no gosto por companhia, na atenção ao humor de quem está perto e na delicadeza.', familia: 'A família ajuda quando valida o que a criança sente e mostra que a vontade dela também conta.' },
  3: { infancia: 'Na infância, o 3 costuma aparecer na fala solta, no riso fácil e na imaginação que inventa histórias e personagens.', familia: 'A família ajuda quando dá lugar para a expressão e ajuda a terminar o que foi começado.' },
  4: { infancia: 'Na infância, o 4 costuma aparecer no gosto por rotina, por saber o que vem depois e por fazer as coisas com capricho.', familia: 'A família ajuda quando avisa as mudanças com antecedência e celebra o esforço de cada etapa.' },
  5: { infancia: 'Na infância, o 5 costuma aparecer na curiosidade, no movimento e na alegria com o que é novo.', familia: 'A família ajuda quando oferece descobertas com segurança e uma rotina simples para onde voltar.' },
  6: { infancia: 'Na infância, o 6 costuma aparecer no carinho, no cuidado com bichos, plantas e pessoas e no gosto pelo que é bonito.', familia: 'A família ajuda quando retribui o cuidado e lembra que não é preciso agradar a todos.' },
  7: { infancia: 'Na infância, o 7 costuma aparecer no olhar atento, nas perguntas sobre o porquê das coisas e nos momentos de quietude.', familia: 'A família ajuda quando respeita o tempo de pensar e oferece livros, natureza e silêncio.' },
  8: { infancia: 'Na infância, o 8 costuma aparecer na segurança para pedir o que quer, no senso de justiça e na vontade de realizar.', familia: 'A família ajuda quando incentiva a liderança que escuta e ensina a lidar com perder e ganhar.' },
  9: { infancia: 'Na infância, o 9 costuma aparecer na generosidade, na imaginação ampla e na sensibilidade ao que acontece com os outros.', familia: 'A família ajuda quando acolhe a sensibilidade e ensina que cuidar de si vem junto com cuidar dos outros.' },
  11: { infancia: 'Na infância, o 11 costuma aparecer em uma sensibilidade forte, que percebe o clima da casa e sente tudo com intensidade.', familia: 'A família ajuda quando cuida de momentos calmos para recarregar e ouve as ideias com atenção.' },
  22: { infancia: 'Na infância, o 22 costuma aparecer em sonhos grandes e na vontade de construir coisas que durem.', familia: 'A família ajuda quando divide os sonhos em passos pequenos, sem cobrar grandeza.' },
};

export function numeroNaInfancia(n: number): { infancia: string; familia: string } {
  return NUMERO_NA_INFANCIA[chaveNumeroBebe(n)] ?? NUMERO_NA_INFANCIA[chaveSimplesBebe(n)]!;
}
