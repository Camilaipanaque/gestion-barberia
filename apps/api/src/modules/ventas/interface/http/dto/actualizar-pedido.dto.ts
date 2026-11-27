import { IsIn, ValidateIf } from 'class-validator';
import { MetodoPago } from '../../../domain/metodo-pago';

export class ActualizarPedidoDto {
  @IsIn(['cancelada', 'pagada']) estado!: 'cancelada' | 'pagada';

  @ValidateIf((input: ActualizarPedidoDto) => input.estado === 'pagada')
  @IsIn([MetodoPago.EFECTIVO, MetodoPago.YAPE])
  metodoPago?: MetodoPago.EFECTIVO | MetodoPago.YAPE;
}
