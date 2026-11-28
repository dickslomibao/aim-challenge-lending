import { isSwaggerEnabled } from './swagger';

describe('isSwaggerEnabled', () => {
  it('is off unless SWAGGER_ENABLED=true', () => {
    expect(isSwaggerEnabled({})).toBe(false);
    expect(isSwaggerEnabled({ SWAGGER_ENABLED: 'false' })).toBe(false);
    expect(isSwaggerEnabled({ SWAGGER_ENABLED: '1' })).toBe(false);
    expect(isSwaggerEnabled({ SWAGGER_ENABLED: 'true' })).toBe(true);
  });

  it('is always off in production, even when enabled', () => {
    expect(
      isSwaggerEnabled({ SWAGGER_ENABLED: 'true', NODE_ENV: 'production' }),
    ).toBe(false);
  });
});
