/**
 * DEV-362 · Textos de leitura exibidos nas telas e nas explicações dos triângulos nos PDFs.
 * São a reserva do código: onde há linha publicada em `textos_numerologia`, vale o banco.
 * `LEITURA` recebe os textos do banco (`aplicar-textos.ts`). `LEITURA_CODIGO` nunca muda: é o que
 * as telas mostram no servidor e na primeira renderização.
 */

const criarLeitura = () => ({
  /** Rótulo curto de cada número na estrela. */
  rotuloEstrela: {
    1: 'Iniciativa e Autonomia',
    2: 'Sensibilidade e Mediação',
    3: 'Criatividade e Comunicação',
    4: 'Método e Construção',
    5: 'Versatilidade e Movimento',
    6: 'Harmonia e Cuidado',
    7: 'Análise e Profundidade',
    8: 'Poder e Abundância',
    9: 'Compaixão e Humanidade',
    11: 'Intuição e Inspiração',
    22: 'Visão e Manifestação',
  } as Record<number, string>,
  /** Significado de cada número por posição da estrela. */
  significadoEstrela: {
    destino: {
      1: 'Calculado pela data de nascimento (imutável). Destino 1 traça uma jornada de pioneirismo, autonomia e liderança pelo exemplo.',
      2: 'Calculado pela data de nascimento (imutável). Destino 2 conduz sua trajetória por meio da diplomacia, cooperação e parcerias equilibradas.',
      3: 'Calculado pela data de nascimento (imutável). Destino 3 orienta seu caminho pela comunicação inspiradora, criatividade e expansão social.',
      4: 'Calculado pela data de nascimento (imutável). Destino 4 estrutura sua caminhada com método, disciplina, segurança e realizações duradouras.',
      5: 'Calculado pela data de nascimento (imutável). Destino 5 impulsiona movimento contínuo, versatilidade, liberdade e renovação constante.',
      6: 'Calculado pela data de nascimento (imutável). Destino 6 direciona sua estrada ao cuidado responsável, harmonia nas relações e equilíbrio estético.',
      7: 'Calculado pela data de nascimento (imutável). Destino 7 convida ao aprofundamento analítico, sabedoria prática e discernimento espiritual.',
      8: 'Calculado pela data de nascimento (imutável). Destino 8 aponta uma estrada de autoridade executiva, justiça e realização material estruturada.',
      9: 'Calculado pela data de nascimento (imutável). Destino 9 volta sua jornada à compaixão universal, visão ampliada e serviço coletivo.',
      11: 'Calculado pela data de nascimento (imutável). Destino 11 traz alta sensibilidade intuitiva para inspirar, orientar e despertar consciências.',
      22: 'Calculado pela data de nascimento (imutável). Destino 22 une visão elevada e execução prática para construir projetos de grande alcance.',
    },
    expressao: {
      1: 'Soma das letras do nome em uso. Expressão 1 projeta iniciativa firme, independência de ação e coragem para abrir caminhos.',
      2: 'Soma das letras do nome em uso. Expressão 2 manifesta tato, empatia ativa e habilidade natural para conciliar e unir pessoas.',
      3: 'Soma das letras do nome em uso. Expressão 3 comunica com carisma, fluidez verbal e criatividade envolvente em qualquer ambiente.',
      4: 'Soma das letras do nome em uso. Expressão 4 transmite confiabilidade, organização rigorosa e precisão na entrega de resultados.',
      5: 'Soma das letras do nome em uso. Expressão 5 irradia dinamismo, adaptabilidade rápida e magnetismo voltado à inovação.',
      6: 'Soma das letras do nome em uso. Expressão 6 expressa equilíbrio, acolhimento responsável e senso refinado de harmonia e cuidado.',
      7: 'Soma das letras do nome em uso. Expressão 7 revela mente investigativa, rigor intelectual e profundidade analítica respeitável.',
      8: 'Soma das letras do nome em uso. Expressão 8 emana autoridade executiva, pragmatismo estratégico e foco claro em prosperidade sólida.',
      9: 'Soma das letras do nome em uso. Expressão 9 projeta generosidade, tolerância e visão abrangente voltada ao impacto humano.',
      11: 'Soma das letras do nome em uso. Expressão 11 canaliza intuição aguçada e magnetismo inspirador entre o sutil e o prático.',
      22: 'Soma das letras do nome em uso. Expressão 22 traduz visão arquitetônica em realização concreta e organização de grande escala.',
    },
    motivacao: {
      1: 'Vibração das vogais do nome. Motivação 1 revela desejo íntimo de autonomia, protagonismo e liberdade para decidir o próprio rumo.',
      2: 'Vibração das vogais do nome. Motivação 2 busca paz nas relações, pertencimento genuíno e cooperação afetuosa.',
      3: 'Vibração das vogais do nome. Motivação 3 alimenta a alma pela criação artística, expressão autêntica e leveza cotidiana.',
      4: 'Vibração das vogais do nome. Motivação 4 prioriza segurança, ordem previsível e construções sólidas de longo prazo.',
      5: 'Vibração das vogais do nome. Motivação 5 move você pelo desejo constante de liberdade, variedade e descoberta de novos horizontes.',
      6: 'Vibração das vogais do nome. Motivação 6 nutre-se ao cuidar, harmonizar ambientes e proteger quem você valoriza.',
      7: 'Vibração das vogais do nome. Motivação 7 impulsiona a busca silenciosa por verdade, conhecimento profundo e coerência interior.',
      8: 'Vibração das vogais do nome. Motivação 8 direciona sua ambição interna para conquistas tangíveis, soberania e prosperidade com propósito.',
      9: 'Vibração das vogais do nome. Motivação 9 expande a alma através do desapego, da compaixão e da contribuição desinteressada.',
      11: 'Vibração das vogais do nome. Motivação 11 desperta sede intensa de propósito elevado, sintonia intuitiva e inspiração espiritual.',
      22: 'Vibração das vogais do nome. Motivação 22 canaliza o impulso de edificar obras duradouras e soluções práticas de impacto coletivo.',
    },
    missao: {
      1: 'Síntese entre Destino e Expressão. Missão 1 convoca você a inaugurar projetos com coragem individual e autonomia criativa.',
      2: 'Síntese entre Destino e Expressão. Missão 2 orienta sua vocação para mediar conflitos e sustentar pontes de colaboração duradoura.',
      3: 'Síntese entre Destino e Expressão. Missão 3 direciona seus talentos à palavra inspirada, à arte e à expansão otimista.',
      4: 'Síntese entre Destino e Expressão. Missão 4 chama você a transformar ideias em estruturas confiáveis e legados consistentes.',
      5: 'Síntese entre Destino e Expressão. Missão 5 impulsiona renovação de padrões estagnados com inteligência adaptativa e liberdade.',
      6: 'Síntese entre Destino e Expressão. Missão 6 direciona sua entrega ao equilíbrio comunitário, à justiça afetiva e ao cuidado responsável.',
      7: 'Síntese entre Destino e Expressão. Missão 7 pede aprofundamento intelectual e transmissão clara de conhecimento especializado.',
      8: 'Síntese entre Destino e Expressão. Missão 8 orienta o domínio ético dos recursos materiais para gerar prosperidade compartilhada.',
      9: 'Síntese entre Destino e Expressão. Missão 9 convida ao serviço humanitário lúcido, acolhimento amplo e conclusão sábia de ciclos.',
      11: 'Síntese entre Destino e Expressão. Missão 11 sustenta uma frequência inspiradora para iluminar decisões e despertar percepções.',
      22: 'Síntese entre Destino e Expressão. Missão 22 une visão estratégica e execução concreta para construir realizações de escala ampla.',
    },
    impressao: {
      1: 'Vibração das consoantes do nome. Impressão 1 transmite postura firme, independente e preparada para tomar a frente.',
      2: 'Vibração das consoantes do nome. Impressão 2 projeta gentileza, escuta receptiva e presença acolhedora de fácil aproximação.',
      3: 'Vibração das consoantes do nome. Impressão 3 irradia carisma imediato, simpatia articulada e energia criativa envolvente.',
      4: 'Vibração das consoantes do nome. Impressão 4 comunica solidez, seriedade profissional e confiabilidade organizada à primeira vista.',
      5: 'Vibração das consoantes do nome. Impressão 5 passa vitalidade versátil, presença ágil e abertura natural para o novo.',
      6: 'Vibração das consoantes do nome. Impressão 6 transparece equilíbrio estético, senso de cuidado e postura conciliadora.',
      7: 'Vibração das consoantes do nome. Impressão 7 projeta distinção analítica, discrição elegante e autoridade reflexiva.',
      8: 'Vibração das consoantes do nome. Impressão 8 transmite força executiva, clareza estratégica e presença de alta autoridade.',
      9: 'Vibração das consoantes do nome. Impressão 9 revela amplitude humana, generosidade serena e acolhimento sem barreiras.',
      11: 'Vibração das consoantes do nome. Impressão 11 irradia sensibilidade magnética e lucidez inspiradora desde o primeiro contato.',
      22: 'Vibração das consoantes do nome. Impressão 22 comunica capacidade monumental de planejamento e firmeza realizadora.',
    },
  } as Record<'destino' | 'expressao' | 'motivacao' | 'missao' | 'impressao', Record<number, string>>,
  /** Arcanos 1 a 22 no painel do triângulo. */
  arcanoCiclo: {
    1: 'Arquétipo do criador consciente: transforma intenção em resultado com magnetismo e liderança. Favorece autonomia, protagonismo e abertura de novos ciclos.',
    2: 'Guardiã dos mistérios interiores: opera no silêncio, na intuição profunda e na sabedoria subconsciente. Favorece reflexão, estudo e percepção do que os outros não enxergam.',
    3: 'Governa criatividade, fertilidade e abundância — o que for plantado com cuidado tende a florescer. Favorece expressão genuína, projetos criativos e relacionamentos nutritivos.',
    4: 'Vibração da ordem, disciplina e autoridade fundamentada em mérito. Não produz resultados rápidos, mas cria bases que sustentam décadas.',
    5: 'Ponte entre o material e o espiritual: governa ensinamento, propósito e transmissão de sabedoria. Favorece estudos aprofundados e o papel de mentor ou referência.',
    6: 'Governa as grandes escolhas e parcerias que definem trajetórias. Favorece relacionamentos significativos quando razão e emoção estão integradas.',
    7: 'Vitória conquistada pelo domínio das forças internas e direcionamento claro da vontade. Favorece superação de obstáculos e foco sob pressão.',
    8: 'Lei de causa e efeito: integridade e responsabilidade determinam os resultados com precisão. O campo aqui é altamente sensível à honestidade — não há atalhos, mas também não há injustiças duradouras.',
    9: 'Sabedoria que vem da experiência vivida, da introspecção e da integração de ciclos encerrados. Favorece retiro, síntese do percorrido e preparação para um novo capítulo.',
    10: 'Governa os grandes ciclos de virada que redesenham o terreno da vida independentemente da vontade. Favorece adaptação estratégica — quem compreende os ciclos navega com elegância.',
    11: 'Poder que nasce do domínio amoroso dos próprios impulsos, não da dominação. Favorece autodomínio e influência pelo exemplo — Número Mestre que amplifica tanto talentos quanto desafios.',
    12: 'Poder da pausa voluntária: suspensão necessária onde o melhor movimento é nenhum movimento. O que parece estagnação frequentemente é gestação de algo novo sob a superfície.',
    13: 'Transformação radical e irreversível — não fim, mas encerramento de ciclos que libera energia criativa extraordinária. O que precisa se encerrar aqui abre espaço genuinamente novo.',
    14: 'Alquimia interior: combinação paciente de opostos para criar equilíbrio. Favorece processos de cura e ajuste fino — pequenas correções consistentes produzem transformações profundas.',
    15: 'Forças inconscientes que, reconhecidas e integradas, se convertem em potência genuína. Favorece liberação de dependências e transformação do que foi suprimido em força consciente.',
    16: 'Ruptura súbita de estruturas falsas que revela verdades encobertadas. O que desmorona aqui libera espaço para reconstrução com muito mais integridade.',
    17: 'Renovação, esperança fundamentada e generosidade sem cálculo após a tempestade. Favorece expressão autêntica e o potencial de ser referência de clareza para o entorno.',
    18: 'Governa o inconsciente, os pressentimentos e a percepção além do racional. Favorece criatividade emergente do subconsciente — o desafio é distinguir intuição genuína de projeção.',
    19: 'Clareza, vitalidade e potencial de reconhecimento genuíno — uma das energias mais favoráveis do campo. Favorece realização, expansão pública e alegria de viver.',
    20: 'Despertar para um chamado maior e revisão honesta da própria trajetória. Favorece novos começos e a disposição de responder ao que a vida está pedindo com coragem.',
    21: 'Conclusão bem-sucedida de um ciclo e integração completa — uma das energias mais favoráveis do campo. Favorece reconhecimento de longo prazo e a sensação de estar no lugar certo.',
    22: 'Potencial puro: o ponto zero onde tudo é possível e nada está determinado ainda. Número Mestre 22, favorece saltos de fé e novos começos — pede presença e direcionamento consciente.',
  } as Record<number, string>,
  /** Explicação curta de cada triângulo na tela. */
  trianguloTela: {
    vida: 'Aspectos gerais da vida e padrões de existência',
    pessoal: 'Vida íntima, reações internas e sentimentos',
    social: 'Influências externas e como o mundo te percebe',
    destino: 'Resultados esperados, missão e previsões de vida',
  } as Record<string, string>,
  /** A mesma explicação para nome de empresa. */
  trianguloEmpresa: {
    vida:    'Vibração base do nome — energia central que o negócio projeta ao mercado e como é percebido naturalmente por clientes e parceiros.',
    pessoal: 'Cultura interna — os valores, a dinâmica da equipe e a forma como os sócios vivenciam a empresa por dentro.',
    social:  'Posicionamento de mercado — como clientes, concorrentes e o mercado percebem e se relacionam com esta empresa.',
    destino: 'Missão e legado — o propósito de longo prazo do negócio e o impacto que este nome carrega para o futuro.',
  } as Record<string, string>,
  /** Anexos do PDF do Nome Social. */
  trianguloPdf: {
    pessoal: 'Vida íntima e reações internas. Cada letra recebe o dia do nascimento reduzido.',
    social: 'Influências externas e percepção pública. Cada letra recebe o mês do nascimento reduzido.',
    destino: 'Resultados e realização de longo prazo. Cada letra recebe a soma reduzida do dia e do mês de nascimento.',
  } as Record<string, string>,
  /** Anexos do PDF do bebê. */
  trianguloBebe: {
    pessoal: 'O mundo de dentro: como tende a sentir e reagir. Cada letra recebe o dia do nascimento.',
    social: 'O mundo de fora: como os outros tendem a perceber. Cada letra recebe o mês do nascimento.',
    destino: 'Os caminhos de longo prazo. Cada letra recebe a soma do dia e do mês do nascimento.',
  } as Record<string, string>,
  /** Anexos do PDF do nome artístico. */
  trianguloArtistico: {
    pessoal: 'O lado íntimo de quem sobe ao palco: como você tende a sentir e reagir. Cada letra recebe o dia do nascimento.',
    social: 'A imagem pública: como o público tende a perceber o nome. Cada letra recebe o mês do nascimento.',
    destino: 'Os resultados de longo prazo da carreira. Cada letra recebe a soma do dia e do mês do nascimento.',
  } as Record<string, string>,
});

export const LEITURA = criarLeitura();
export type LeituraTelas = typeof LEITURA;

export const LEITURA_CODIGO: LeituraTelas = criarLeitura();
