/**
 * Cloud Hospital Management System (CloudHMS)
 * Amazon Cognito Client-Side Authentication Service
 * Communicates directly with AWS Cognito Identity Provider endpoints via pure Fetch API
 */

const CognitoService = {
  // Configuration populated from Terraform outputs or manual configuration
  config: {
    region: 'us-east-1',
    userPoolId: '',      // e.g. 'us-east-1_abc123'
    clientId: '',        // e.g. '1234567890abcdef'
    isConfigured: false
  },

  // Token storage keys
  STORAGE_KEYS: {
    ID_TOKEN: 'cloudhms_id_token',
    ACCESS_TOKEN: 'cloudhms_access_token',
    REFRESH_TOKEN: 'cloudhms_refresh_token',
    USER_PROFILE: 'cloudhms_cognito_profile'
  },

  init(userPoolId, clientId, region = 'us-east-1') {
    if (userPoolId && clientId) {
      this.config.userPoolId = userPoolId;
      this.config.clientId = clientId;
      this.config.region = region;
      this.config.isConfigured = true;
    }
  },

  /**
   * Authenticate user with Amazon Cognito via USER_PASSWORD_AUTH
   */
  async signIn(email, password) {
    if (!this.config.isConfigured) {
      console.warn('CognitoService: UserPoolId/ClientId not configured. Using local demo session.');
      return this.mockSignIn(email);
    }

    const endpoint = `https://cognito-idp.${this.config.region}.amazonaws.com/`;
    const payload = {
      AuthFlow: 'USER_PASSWORD_AUTH',
      ClientId: this.config.clientId,
      AuthParameters: {
        USERNAME: email,
        PASSWORD: password
      }
    };

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-amz-json-1.1',
          'X-Amz-Target': 'AWSCognitoIdentityProviderService.InitiateAuth'
        },
        body: JSON.stringify(payload)
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || data.__type || 'Cognito authentication failed.');
      }

      if (data.AuthenticationResult) {
        const { IdToken, AccessToken, RefreshToken } = data.AuthenticationResult;

        // Parse claims from JWT IdToken
        const profile = this.parseJwt(IdToken);

        // Store tokens securely in SessionStorage
        sessionStorage.setItem(this.STORAGE_KEYS.ID_TOKEN, IdToken);
        sessionStorage.setItem(this.STORAGE_KEYS.ACCESS_TOKEN, AccessToken);
        if (RefreshToken) {
          localStorage.setItem(this.STORAGE_KEYS.REFRESH_TOKEN, RefreshToken);
        }
        sessionStorage.setItem(this.STORAGE_KEYS.USER_PROFILE, JSON.stringify(profile));

        return {
          success: true,
          profile,
          tokens: { IdToken, AccessToken }
        };
      }

      if (data.ChallengeName) {
        return {
          success: false,
          challenge: data.ChallengeName,
          session: data.Session,
          message: `Challenge required: ${data.ChallengeName}`
        };
      }
    } catch (err) {
      return {
        success: false,
        error: err.message
      };
    }
  },

  /**
   * Helper to decode standard JWT payloads in browser
   */
  parseJwt(token) {
    try {
      const base64Url = token.split('.')[1];
      const base64 = base64Url.replace(/-/g, '+').replace(/_/g, '/');
      const jsonPayload = decodeURIComponent(
        atob(base64)
          .split('')
          .map(c => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
          .join('')
      );
      const parsed = JSON.parse(jsonPayload);

      // Extract Cognito Group role
      let groups = parsed['cognito:groups'] || [];
      if (typeof groups === 'string') groups = [groups];

      let role = 'Receptionist';
      if (groups.includes('Administrator')) role = 'Administrator';
      else if (groups.includes('Doctor')) role = 'Doctor';
      else if (groups.includes('Receptionist')) role = 'Receptionist';

      return {
        sub: parsed.sub,
        email: parsed.email,
        name: parsed.name || parsed.email,
        role: role,
        groups: groups,
        exp: parsed.exp
      };
    } catch {
      return null;
    }
  },

  getIdToken() {
    return sessionStorage.getItem(this.STORAGE_KEYS.ID_TOKEN);
  },

  getUserProfile() {
    const raw = sessionStorage.getItem(this.STORAGE_KEYS.USER_PROFILE);
    return raw ? JSON.parse(raw) : null;
  },

  signOut() {
    sessionStorage.removeItem(this.STORAGE_KEYS.ID_TOKEN);
    sessionStorage.removeItem(this.STORAGE_KEYS.ACCESS_TOKEN);
    sessionStorage.removeItem(this.STORAGE_KEYS.USER_PROFILE);
    localStorage.removeItem(this.STORAGE_KEYS.REFRESH_TOKEN);
  },

  mockSignIn(email) {
    // Fallback simulation for offline/academic review
    let role = 'Receptionist';
    let name = 'Sarah Jenkins';

    if (email.includes('admin')) {
      role = 'Administrator';
      name = 'Marcus Wright';
    } else if (email.includes('connor') || email.includes('doc')) {
      role = 'Doctor';
      name = 'Dr. Sarah Connor, MD';
    }

    const mockProfile = {
      sub: `cognito-mock-${Date.now()}`,
      email,
      name,
      role,
      groups: [role]
    };

    sessionStorage.setItem(this.STORAGE_KEYS.USER_PROFILE, JSON.stringify(mockProfile));
    return { success: true, profile: mockProfile };
  }
};
