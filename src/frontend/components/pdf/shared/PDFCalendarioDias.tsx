import { View, Text } from '@react-pdf/renderer';
import { BODY_FONT, BODY_FONT_BOLD } from './PDFFonts';
import {
  COR_STATUS_DIA,
  DIAS_SEMANA_CURTOS,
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
  compacto = false,
}: {
  dias: readonly DiaNome[];
  dataPrevista: string;
  corPrevista: string;
  corTexto: string;
  compacto?: boolean;
}) {
  const larguraCelula = compacto ? 20 : 28;
  const alturaCelula = compacto ? 14 : 24;
  const fonteCelula = compacto ? 8 : 11;
  const meses = montarCalendario(dias, dataPrevista);
  const usados = (['bom', 'atencao', 'bloqueio'] as StatusDiaNome[]).filter((s) => dias.some((d) => d.status === s));

  return (
    <View wrap={false} style={{ backgroundColor: '#FFFFFF', borderRadius: 16, padding: compacto ? 5 : 12 }}>
      <View style={{ flexDirection: 'row', gap: 22, justifyContent: 'center' }}>
        {meses.map((mes) => (
          <View key={mes.rotulo} style={{ width: 7 * larguraCelula + 22 }}>
            <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: 11, color: corTexto, marginBottom: 5, textAlign: 'center' }}>
              {mes.rotulo}
            </Text>
            <View style={{ flexDirection: 'row', gap: 3, marginBottom: 3 }}>
              {DIAS_SEMANA_CURTOS.map((d, i) => (
                <Text key={i} style={{ width: larguraCelula, textAlign: 'center', fontFamily: BODY_FONT_BOLD, fontSize: compacto ? 8 : 10, color: '#8C7B76' }}>
                  {d}
                </Text>
              ))}
            </View>
            {mes.semanas.map((semana, si) => (
              <View key={si} style={{ flexDirection: 'row', gap: 3, marginBottom: 3 }}>
                {semana.map((c, ci) => (
                  <View
                    key={ci}
                    style={{
                      width: larguraCelula,
                      height: alturaCelula,
                      borderRadius: 6,
                      alignItems: 'center',
                      justifyContent: 'center',
                      backgroundColor: c ? COR_STATUS_DIA[c.status].fundo : 'transparent',
                      ...(c?.prevista ? { borderWidth: 2, borderStyle: 'solid' as const, borderColor: corPrevista } : {}),
                    }}
                  >
                    {c ? (
                      <Text style={{ fontFamily: BODY_FONT_BOLD, fontSize: fonteCelula, color: COR_STATUS_DIA[c.status].texto }}>
                        {c.dia}
                      </Text>
                    ) : null}
                  </View>
                ))}
              </View>
            ))}
          </View>
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 14, alignItems: 'center', justifyContent: 'center', marginTop: 5 }}>
        {usados.map((s) => (
          <View key={s} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <View style={{ width: 10, height: 10, borderRadius: 3, backgroundColor: COR_STATUS_DIA[s].fundo }} />
            <Text style={{ fontFamily: BODY_FONT, fontSize: 10, color: '#6B5A55' }}>{COR_STATUS_DIA[s].rotulo}</Text>
          </View>
        ))}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
          <View style={{ width: 10, height: 10, borderRadius: 3, borderWidth: 2, borderStyle: 'solid', borderColor: corPrevista }} />
          <Text style={{ fontFamily: BODY_FONT, fontSize: 10, color: '#6B5A55' }}>Data prevista</Text>
        </View>
      </View>
    </View>
  );
}
