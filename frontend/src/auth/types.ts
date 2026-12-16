export type SchoolMembership = {
  id: string
  school_id: string
  school_name: string
  school_slug: string
  role_code: 'SCHOOL_ADMIN' | 'ADMISSIONS_COORDINATOR' | 'TEACHER' | 'FEE_ADMINISTRATOR'
  role_name: string
  status: string
}

export type CurrentUser = {
  id: string
  full_name: string
  email: string
  phone: string | null
  is_active: boolean
  is_verified: boolean
  last_login: string | null
}

export type AuthPayload = {
  user: CurrentUser
  memberships: SchoolMembership[]
  access_token: string
  token_type: 'bearer'
  expires_in: number
}
