import { Body, Controller, HttpCode, Post } from "@nestjs/common";
import { Public } from "../../common/decorators/public.decorator.js";
import { AuthService } from "./auth.service.js";
import { LoginDto, RegisterDto } from "./auth.dto.js";

@Controller()
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()                       // ← 不加会被全局 AuthGuard 拦成 401
  @Post('register')
  @HttpCode(200)                  // ← @Post 默认 201，按 {code:200} 判断就得改
  async register(@Body() dto: RegisterDto) {
    const user = await this.authService.register(dto);
    return { code: 200, data: user };
  }

  @Public()
  @Post('login')
  @HttpCode(200)
  async login(@Body() dto: LoginDto) {
    console.log('login~~', dto);
    const data = await this.authService.login(dto);  // { token, user }
    return { code: 200, data };
  }
}