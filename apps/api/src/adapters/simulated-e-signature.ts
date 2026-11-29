import { Injectable } from '@nestjs/common';
import type {
  ESignature,
  SignatureRequest,
  SignatureResult,
} from '@whitebank/contracts';

import { readSimulationMode, SimulatedService } from './simulation';

/**
 * SIMULATED e-signature provider (challenge mechanics: no real providers). In ok mode the
 * borrower signs at once; the same request key returns the same envelope.
 */
@Injectable()
export class SimulatedESignature
  extends SimulatedService
  implements ESignature
{
  readonly key = 'eSignature' as const;
  readonly port = 'ESignature';
  mode = readSimulationMode(process.env.SIMULATED_ESIGN_MODE);
  private readonly envelopes = new Map<string, SignatureResult>();

  requestSignature(request: SignatureRequest): Promise<SignatureResult> {
    return this.answer(() => {
      const known = this.envelopes.get(request.requestKey);
      if (known) return known;
      const n = String(this.envelopes.size + 1).padStart(6, '0');
      const result: SignatureResult = {
        envelopeId: `ENV-${n}`,
        signedAt: new Date().toISOString(),
        certificate: `CERT-${n}-${request.documentHash.slice(0, 12)}`,
      };
      this.envelopes.set(request.requestKey, result);
      return result;
    });
  }

  describe() {
    return [
      {
        subject: 'Any disclosure',
        response:
          'Signed by the borrower at once, with an envelope and an audit certificate.',
      },
    ];
  }
}
