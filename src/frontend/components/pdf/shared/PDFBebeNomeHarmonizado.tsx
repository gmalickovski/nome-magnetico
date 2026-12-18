/**
 * "O nome harmonizado" (DEV-359): página do manual do bebê já registrado. O registro não muda;
 * aqui entra o que a forma harmonizada traz e como a família pode usá-la.
 */
import { View, Text } from '@react-pdf/renderer';
import { BODY_FONT, BODY_FONT_BOLD, TITLE_FONT } from './PDFFonts';

interface TemaHarmonizado {
  texto: string;
  tinta: string;
  corpo: string;
  suave: string;
}

const USOS = [
  { titulo: 'Em casa e nas lembranças', texto: 'No quadro do quarto, no álbum, nos convites e nas lembrancinhas.' },
  { titulo: 'No dia a dia', texto: 'Nos bilhetes, nas etiquetas e, mais tarde, quando a criança aprender a escrever o nome.' },
  { titulo: 'Nos documentos', texto: 'Sempre exatamente como está no registro, inclusive na escola e na saúde.' },
];

export function PDFBebeNomeHarmonizado({
  expressao,
  jeito,
  arquetipo,
  tema,
  manual = false,
}: {
  expressao: number;
  /** Texto de como a Expressão do nome harmonizado se mostra. */
  jeito: string;
  arquetipo: string;
  tema: TemaHarmonizado;
  manual?: boolean;
}) {
  const paragrafo = { fontFamily: BODY_FONT, fontSize: 10, lineHeight: 1.5, color: tema.corpo } as const;
  const rotulo = {
    fontFamily: BODY_FONT_BOLD,
    fontSize: 10,
    letterSpacing: 0.9,
    textTransform: 'uppercase',
    color: tema.texto,
    marginBottom: 3,
  } as const;
  return (
    <View>
      <View style={{ backgroundColor: tema.suave, borderRadius: 16, padding: 12, marginBottom: 10 }} wrap={false}>
        <Text style={rotulo}>O que essa forma convida a mostrar · Expressão {expressao}</Text>
        <Text style={{ fontFamily: TITLE_FONT, fontSize: 14, color: tema.tinta, marginBottom: 4 }}>{arquetipo}</Text>
        <Text style={paragrafo}>{jeito}</Text>
      </View>

      {!manual && <View wrap={false}>
        <Text style={{ fontFamily: TITLE_FONT, fontSize: 13.5, color: tema.tinta, marginBottom: 6 }}>Como usar</Text>
        <View style={{ flexDirection: 'row', gap: 8, marginBottom: 10 }}>
          {USOS.map((u) => (
            <View key={u.titulo} style={{ flex: 1, backgroundColor: '#FFFFFF', borderRadius: 14, padding: 10 }}>
              <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 10.5, color: tema.tinta, marginBottom: 3 }}>{u.titulo}</Text>
              <Text style={paragrafo}>{u.texto}</Text>
            </View>
          ))}
        </View>
      </View>}

    </View>
  );
}
