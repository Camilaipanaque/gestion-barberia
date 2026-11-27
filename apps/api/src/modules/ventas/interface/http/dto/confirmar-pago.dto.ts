import { Equals, IsIn } from 'class-validator';
import { MetodoPago } from '../../../domain/metodo-pago';

export class ConfirmarPagoDto {
  @IsIn([MetodoPago.EFECTIVO, MetodoPago.YAPE])
  metodoPago!: MetodoPago.EFECTIVO | MetodoPago.YAPE;

  @Equals(true)
  confirmaRecepcion!: boolean;
}
