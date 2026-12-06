import { View, Text } from '@react-pdf/renderer';
import { BODY_FONT, BODY_FONT_BOLD } from './PDFFonts';
import {
  COR_STATUS_DIA,
  montarCalendario,
  type DiaNome,
  type StatusDiaNome,
} from '../../../../shared/nome-bebe/calendario';

/** Dias possíveis do parto como calendário, com os dias reais do mês (DEV-359). */
export function PDFCalendarioDias({
  dias,
  dataPrevista,
  corPrevista,
  corTexto,
}: {
  dias: readonly DiaNome[];
  dataPrevista: string;
  corPrevista: string;
  corTexto: string;
}) {
  const meses = montarCalendario(dias, dataPrevista);
  const usados = (['bom', 'atencao', 'bloqueio'] as StatusDiaNome[]).filter((s) => dias.some((d) => d.status === s));

  const legenda = [
    ...usados.map((status) => COR_STATUS_DIA[status]),
    { fundo: corPrevista, texto: '#FFFFFF', rotulo: 'Data prevista' },
  ];
  return (
    <View wrap={false} style={{ marginTop: 5 }}>
      <Text style={{ fontFamily: BODY_FONT, fontSize: 8, color: corTexto, marginBottom: 5 }}>
        {meses.map(({ rotulo }) => rotulo).join(' · ')}
      </Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 3 }}>
        {dias.map(({ data, status }) => {
          const prevista = data === dataPrevista;
          const cor = COR_STATUS_DIA[status];
          const label = meses.length === 1 ? String(Number(data.slice(0, 2))) : data.slice(0, 5);
          return (
            <View key={data} style={{
              width: '6%', height: 21, borderRadius: 6, alignItems: 'center', justifyContent: 'center',
              backgroundColor: prevista ? corPrevista : cor.fundo,
            }}>
              <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 8, color: prevista ? '#FFFFFF' : cor.texto }}>
                {label}
              </Text>
            </View>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 9, marginTop: 6 }}>
        {legenda.map(({ fundo, rotulo }) => (
          <View key={rotulo} style={{ flexDirection: 'row', gap: 4, alignItems: 'center' }}>
            <View style={{ width: 8, height: 8, borderRadius: 3, backgroundColor: fundo }} />
            <Text style={{ fontFamily: BODY_FONT, fontSize: 7.5, color: corTexto }}>{rotulo}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}
