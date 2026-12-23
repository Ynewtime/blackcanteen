declare const __BASE_URL__: string | undefined
declare const __IS_PROD__: boolean | undefined

export const BASE_URL: string = typeof __BASE_URL__ === 'string' ? __BASE_URL__ : '/'
export const IS_PROD: boolean = typeof __IS_PROD__ === 'boolean' ? __IS_PROD__ : false
