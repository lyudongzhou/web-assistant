import { Controller, Get } from '@nestjs/common'
import { parsePublicKeysEnv } from '../gateway/signature.js'

@Controller('health')
export class HealthController {
  @Get()
  health(): {
    ok: true
    hasApiKey: boolean
    signatureVerify: { enabled: boolean; kids: string[] }
  } {
    const kids = Object.keys(parsePublicKeysEnv())
    return {
      ok: true,
      hasApiKey: Boolean(process.env.DEEPSEEK_API_KEY),
      signatureVerify: { enabled: kids.length > 0, kids },
    }
  }
}
