import { View, Text, Svg, Circle } from '@react-pdf/renderer';
import { BODY_FONT, BODY_FONT_BOLD, TITLE_FONT } from './PDFFonts';
import type { CorNome } from '../../../../shared/nome-bebe/cores-nome';

interface TemaCores {
  tinta: string;
  corpo: string;
  suave: string;
}

const IDEIAS = [
  { titulo: 'No quarto', texto: 'Um detalhe na parede, na manta ou no móbile.' },
  { titulo: 'No enxoval', texto: 'Uma roupinha especial, como a da saída da maternidade.' },
  { titulo: 'Nas lembranças', texto: 'O laço da lembrancinha, o convite ou a capa do álbum.' },
];

function Amostra({ cor, tema }: { cor: CorNome; tema: TemaCores }) {
  return (
    <View style={{ width: 96, alignItems: 'center', gap: 6 }} wrap={false}>
      <Svg width={58} height={58} viewBox="0 0 58 58">
        {cor.hex ? (
          <Circle cx={29} cy={29} r={28} fill={cor.hex} stroke="#BDB2AE" strokeWidth={0.8} />
        ) : (
          <>
            <Circle cx={19} cy={22} r={15} fill="#F9DCE2" />
            <Circle cx={39} cy={22} r={15} fill="#DCEBF8" />
            <Circle cx={29} cy={39} r={15} fill="#F8EFC9" />
          </>
        )}
      </Svg>
      <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 11, color: tema.tinta, textAlign: 'center' }}>{cor.nome}</Text>
    </View>
  );
}

/** Conteúdo da página "As cores de [nome]" do manual do bebê (DEV-359). */
export function PDFCoresBebe({ cores, tema }: { cores: CorNome[]; tema: TemaCores }) {
  const paragrafo = { fontFamily: BODY_FONT, fontSize: 10.5, lineHeight: 1.5, color: tema.corpo } as const;
  return (
    <View>
      <View style={{ backgroundColor: '#FFFFFF', borderRadius: 18, paddingVertical: 22, paddingHorizontal: 14, marginBottom: 14 }} wrap={false}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 14 }}>
          {cores.map((cor) => (
            <Amostra key={cor.nome} cor={cor} tema={tema} />
          ))}
        </View>
      </View>

      <Text style={{ fontFamily: TITLE_FONT, fontSize: 14, color: tema.tinta, marginBottom: 8 }}>Ideias para usar</Text>
      <View style={{ flexDirection: 'row', gap: 10, marginBottom: 14 }}>
        {IDEIAS.map((i) => (
          <View key={i.titulo} style={{ flex: 1, backgroundColor: '#FFFFFF', borderRadius: 16, padding: 12 }}>
            <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 11, color: tema.tinta, marginBottom: 4 }}>{i.titulo}</Text>
            <Text style={{ ...paragrafo, fontSize: 10 }}>{i.texto}</Text>
          </View>
        ))}
      </View>

      <View style={{ backgroundColor: tema.suave, borderRadius: 14, padding: 12 }} wrap={false}>
        <Text style={paragrafo}>Fiquem com as que combinam com o gosto de vocês. Os tons deste manual são aproximados.</Text>
      </View>
    </View>
  );
}
