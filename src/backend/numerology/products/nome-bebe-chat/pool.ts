/**
 * Banco de nomes do caminho do bebê no chat (DEV-326).
 *
 * Cada nome tem etiquetas de estilo. Banco próprio deste caminho: o `nome-bebe.ts` antigo e o
 * Nome Social não dependem dele. A seleção combina o ranking nacional do Censo 2022 (IBGE)
 * com os registros de nascimento publicados pela Arpen-Brasil. Os estilos são editoriais.
 */

export type EstiloNome = 'classico' | 'moderno' | 'curto' | 'biblico' | 'internacional';
export type SexoBebe = 'menina' | 'menino' | 'indefinido';

interface NomeComEstilo {
  nome: string;
  estilos: readonly EstiloNome[];
}

const n = (nome: string, ...estilos: EstiloNome[]): NomeComEstilo => ({ nome, estilos });

function comEstilos(estilos: readonly EstiloNome[], nomes: readonly string[]): NomeComEstilo[] {
  return nomes.map((nome) => ({ nome, estilos }));
}

const MENINAS: NomeComEstilo[] = [
  n('Alice', 'classico', 'curto'), n('Helena', 'classico'), n('Laura', 'classico'),
  n('Maria', 'classico', 'biblico'), n('Sofia', 'classico', 'internacional'),
  n('Valentina', 'moderno', 'internacional'), n('Manuela', 'classico'), n('Isabella', 'classico', 'internacional'),
  n('Heloísa', 'classico'), n('Luiza', 'classico'), n('Lara', 'curto', 'moderno'), n('Mel', 'curto', 'moderno'),
  n('Lívia', 'classico'), n('Cecília', 'classico'), n('Eloá', 'moderno'), n('Júlia', 'classico'),
  n('Marina', 'classico'), n('Clara', 'classico', 'curto'), n('Beatriz', 'classico'), n('Lorena', 'moderno'),
  n('Antonella', 'internacional', 'moderno'), n('Yasmin', 'internacional'), n('Maitê', 'moderno'),
  n('Aurora', 'classico', 'moderno'), n('Esther', 'biblico'), n('Rebeca', 'biblico'), n('Sara', 'biblico', 'curto'),
  n('Raquel', 'biblico', 'classico'), n('Ana', 'classico', 'curto'), n('Eva', 'biblico', 'curto'),
  n('Lia', 'curto', 'biblico'), n('Bia', 'curto', 'moderno'), n('Luna', 'moderno', 'curto'), n('Nina', 'curto', 'internacional'),
  n('Olívia', 'internacional', 'classico'), n('Emma', 'internacional', 'curto'), n('Mia', 'internacional', 'curto'),
  n('Zoe', 'internacional', 'curto'), n('Gabriela', 'classico', 'biblico'), n('Rafaela', 'classico', 'biblico'),
  n('Isadora', 'classico'), n('Mariana', 'classico'), n('Carolina', 'classico'), n('Camila', 'classico'),
  n('Bianca', 'classico'), n('Alícia', 'moderno'), n('Elisa', 'classico'), n('Ayla', 'moderno', 'internacional'),
  n('Maya', 'internacional', 'curto'), n('Tainá', 'moderno'), n('Léa', 'curto', 'internacional'), n('Noa', 'curto', 'biblico'),
  ...comEstilos(['classico'], [
    'Francisca', 'Antônia', 'Juliana', 'Adriana', 'Fernanda', 'Márcia', 'Patrícia',
    'Amanda', 'Letícia', 'Aline', 'Bruna', 'Sandra', 'Vitória', 'Larissa',
    'Luciana', 'Vanessa', 'Luana', 'Isabela', 'Vera', 'Cláudia', 'Renata',
    'Sônia', 'Simone', 'Eliane', 'Rita', 'Cristiane', 'Carla', 'Rosângela',
    'Natália', 'Daniela', 'Fabiana', 'Josefa', 'Ângela', 'Marlene', 'Lúcia',
    'Aparecida', 'Elaine', 'Raimunda', 'Alessandra', 'Flávia', 'Daniele', 'Thaís',
    'Regina', 'Viviane', 'Luzia', 'Isabel', 'Silvana', 'Sueli', 'Daiane',
    'Érica', 'Tatiane', 'Janaína', 'Andressa', 'Mônica', 'Marta', 'Sílvia',
    'Eduarda', 'Cristina', 'Lavínia', 'Irene', 'Marcela',
  ]),
  ...comEstilos(['biblico'], [
    'Débora', 'Joana', 'Priscila', 'Ester', 'Talita', 'Míriam',
  ]),
  ...comEstilos(['classico', 'curto'], [
    'Rosa', 'Paula', 'Laís', 'Célia', 'Tânia',
  ]),
  ...comEstilos(['moderno', 'internacional'], [
    'Jéssica', 'Jaqueline', 'Sabrina', 'Sophia', 'Nicole', 'Brenda', 'Emily',
    'Ingrid', 'Melissa', 'Ágatha', 'Milena', 'Caroline', 'Geovana', 'Giovana',
  ]),
  ...comEstilos(['classico', 'biblico'], [
    'Maria Clara', 'Maria Eduarda', 'Maria Cecília', 'Maria Helena', 'Maria Luiza', 'Maria Júlia', 'Maria Vitória',
    'Maria Laura', 'Maria Letícia', 'Maria Sophia', 'Ana Clara', 'Ana Luísa', 'Ana Júlia', 'Ana Laura',
    'Ana Beatriz', 'Ana Vitória', 'Ana Lívia', 'Ana Cecília', 'Ana Helena', 'Ana Teresa', 'Ana Paula',
  ]),
  ...comEstilos(['moderno', 'biblico'], [
    'Maria Alice', 'Maria Flor', 'Maria Liz', 'Maria Ísis', 'Maria Eloá', 'Maria Maitê', 'Ana Liz',
    'Ana Sofia', 'Ana Valentina',
  ]),
];

const MENINOS: NomeComEstilo[] = [
  n('Miguel', 'classico', 'biblico'), n('Arthur', 'classico', 'internacional'), n('Heitor', 'classico'),
  n('Theo', 'curto', 'moderno'), n('Davi', 'biblico', 'curto'), n('Gabriel', 'biblico', 'classico'),
  n('Bernardo', 'classico'), n('Samuel', 'biblico'), n('João', 'classico', 'curto'), n('Pedro', 'classico', 'biblico'),
  n('Lorenzo', 'internacional', 'moderno'), n('Matheus', 'biblico', 'classico'), n('Lucas', 'biblico', 'classico'),
  n('Benjamin', 'biblico', 'internacional'), n('Nicolas', 'internacional'), n('Guilherme', 'classico'),
  n('Rafael', 'biblico', 'classico'), n('Joaquim', 'classico'), n('Henrique', 'classico'), n('Gustavo', 'classico'),
  n('Murilo', 'classico'), n('Enzo', 'curto', 'moderno'), n('Isaac', 'biblico'), n('Noah', 'internacional', 'biblico', 'curto'),
  n('Ravi', 'curto', 'moderno'), n('Caio', 'curto', 'classico'), n('Léo', 'curto'), n('Igor', 'curto', 'classico'),
  n('Ian', 'curto', 'internacional'), n('Levi', 'biblico', 'curto'), n('Elias', 'biblico'), n('Daniel', 'biblico', 'classico'),
  n('Thomas', 'internacional'), n('Antônio', 'classico'), n('Francisco', 'classico'), n('Otávio', 'classico'),
  n('Vicente', 'classico'), n('Felipe', 'classico', 'biblico'), n('Bento', 'curto', 'classico'), n('Gael', 'curto', 'moderno'),
  n('Ryan', 'internacional', 'curto'), n('Liam', 'internacional', 'curto'), n('Oliver', 'internacional'),
  n('Rodrigo', 'classico'), n('Vitor', 'classico', 'curto'), n('Eduardo', 'classico'), n('Emanuel', 'biblico', 'classico'),
  n('Ítalo', 'moderno'), n('Kauê', 'moderno', 'curto'),
  ...comEstilos(['classico'], [
    'Carlos', 'Paulo', 'Marcos', 'Bruno', 'Marcelo', 'Leonardo', 'André',
    'Fernando', 'Fábio', 'Manoel', 'Leandro', 'Márcio', 'Ricardo', 'Alexandre',
    'Jorge', 'Edson', 'Vinícius', 'Roberto', 'Sérgio', 'Sebastião', 'Júlio',
    'Cláudio', 'Luciano', 'Adriano', 'Renato', 'Geraldo', 'Rogério', 'Flávio',
    'Ronaldo', 'Danilo', 'Mário', 'Robson', 'Cícero', 'Maurício', 'Reginaldo',
    'Marco', 'Gilberto', 'Cristiano', 'Manuel', 'Fabrício', 'Diogo', 'Nelson',
    'Benedito', 'Mauro', 'Fabiano', 'Jair', 'Wagner', 'Silvio', 'Hélio',
    'Hugo', 'Augusto', 'Juliano', 'César', 'Sandro', 'Celso', 'Alberto',
    'Rubens', 'Orlando', 'Osvaldo',
  ]),
  ...comEstilos(['biblico'], [
    'José', 'Mateus', 'Tiago', 'Thiago', 'Jonas', 'Moisés', 'Joel',
    'Josué', 'Israel', 'Adão', 'Isaque', 'Ezequiel', 'Ismael',
  ]),
  ...comEstilos(['classico', 'curto'], [
    'Luiz', 'Luís', 'Ivan', 'Iago', 'Luan', 'Alan',
  ]),
  ...comEstilos(['moderno', 'internacional'], [
    'Anderson', 'Douglas', 'David', 'Wesley', 'Artur', 'Renan', 'Emerson',
    'Jean', 'Willian', 'Ruan', 'Kauan', 'Pablo', 'Breno', 'Everton',
    'Erick', 'Pietro', 'Alisson', 'Cauã', 'William', 'Cristian', 'Antony',
    'Jonathan', 'Ícaro',
  ]),
  ...comEstilos(['classico', 'biblico'], [
    'João Pedro', 'João Gabriel', 'João Lucas', 'João Miguel', 'João Vitor', 'João Henrique', 'João Guilherme',
    'João Paulo', 'João Francisco', 'João Antônio', 'João Felipe', 'José Miguel', 'José Antônio', 'José Henrique',
    'José Augusto', 'Pedro Henrique', 'Pedro Lucas', 'Pedro Miguel', 'Pedro Gabriel', 'Pedro Antônio', 'Pedro Felipe',
    'Luís Felipe', 'Luiz Henrique', 'Luiz Gustavo', 'Davi Lucas', 'Davi Miguel',
  ]),
  ...comEstilos(['moderno', 'biblico'], [
    'Enzo Gabriel', 'Enzo Rafael', 'Enzo Miguel', 'Theo Gabriel', 'Theo Henrique', 'Gael Henrique', 'Gael Miguel',
    'Ravi Miguel',
  ]),
];

const NEUTROS: NomeComEstilo[] = [
  n('Ariel', 'biblico', 'internacional'), n('Alex', 'curto', 'internacional'), n('Sasha', 'curto', 'internacional'),
  n('Kai', 'curto', 'internacional'), n('Sol', 'curto', 'moderno'), n('Noa', 'curto', 'biblico'),
  n('Gael', 'curto', 'moderno'), n('Yuri', 'curto', 'internacional'), n('Dani', 'curto'), n('Lou', 'curto', 'internacional'),
  n('Jordan', 'internacional'), n('Dominique', 'internacional'), n('Eden', 'biblico', 'curto'), n('Maru', 'curto', 'moderno'),
];

const ESTILOS_VALIDOS: ReadonlySet<string> = new Set(['classico', 'moderno', 'curto', 'biblico', 'internacional']);

export function estilosValidos(estilos: readonly string[] | null | undefined): EstiloNome[] {
  return (estilos ?? []).filter((e): e is EstiloNome => ESTILOS_VALIDOS.has(e));
}

/**
 * Pool conforme o sexo. "Ainda não sei" reúne os três grupos, com cotas definidas no motor.
 */
export function poolPorSexo(sexo: SexoBebe): Array<NomeComEstilo & { grupo: 'menina' | 'menino' | 'neutro' }> {
  const com = (lista: NomeComEstilo[], grupo: 'menina' | 'menino' | 'neutro') => lista.map((x) => ({ ...x, grupo }));
  if (sexo === 'menina') return [...com(MENINAS, 'menina'), ...com(NEUTROS, 'neutro')];
  if (sexo === 'menino') return [...com(MENINOS, 'menino'), ...com(NEUTROS, 'neutro')];
  return [...com(MENINAS, 'menina'), ...com(MENINOS, 'menino'), ...com(NEUTROS, 'neutro')];
}

/** Quantos estilos escolhidos o nome atende (para desempate e para o filtro). */
export function aderenciaEstilo(nome: { estilos: readonly EstiloNome[] }, escolhidos: readonly EstiloNome[]): number {
  if (escolhidos.length === 0) return 0;
  return nome.estilos.filter((e) => escolhidos.includes(e)).length;
}
