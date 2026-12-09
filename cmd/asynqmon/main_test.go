package main

import (
	"crypto/tls"
	"strings"
	"testing"

	"github.com/google/go-cmp/cmp"
	"github.com/google/go-cmp/cmp/cmpopts"
	"github.com/hibiken/asynq"
)

func TestParseFlags(t *testing.T) {
	tests := []struct {
		args []string
		want *Config
	}{
		{
			args: []string{"--redis-addr", "localhost:6380", "--redis-db", "3"},
			want: &Config{
				RedisAddr: "localhost:6380",
				RedisDB:   3,

				// Default values
				Port:                  8080,
				RedisPassword:         "",
				RedisTLS:              "",
				RedisURL:              "",
				RedisInsecureTLS:      false,
				RedisClusterNodes:     "",
				MaxPayloadLength:      200,
				MaxResultLength:       200,
				EnableMetricsExporter: false,
				PrometheusServerAddr:  "",
				ReadOnly:              false,

				Args: []string{},
			},
		},
	}

	for _, tc := range tests {
		t.Run(strings.Join(tc.args, " "), func(t *testing.T) {
			cfg, output, err := parseFlags("asynqmon", tc.args)
			if err != nil {
				t.Errorf("parseFlags returned error: %v", err)
			}
			if output != "" {
				t.Errorf("parseFlag returned output=%q, want empty", output)
			}
			if diff := cmp.Diff(tc.want, cfg); diff != "" {
				t.Errorf("parseFlag returned Config %v, want %v; (-want,+got)\n%s", cfg, tc.want, diff)
			}
		})
	}

}

// The Credentials come from --auth-username/--auth-password or from
// AUTH_USERNAME/AUTH_PASSWORD, never from the bare USERNAME many shells set.
func TestParseFlagsCredentials(t *testing.T) {
	t.Run("flags", func(t *testing.T) {
		t.Setenv("USERNAME", "shell-user")
		cfg, _, err := parseFlags("asynqmon", []string{"--auth-username", "operator", "--auth-password", "s3cret"})
		if err != nil {
			t.Fatalf("parseFlags returned error: %v", err)
		}
		if cfg.AuthUsername != "operator" || cfg.AuthPassword != "s3cret" {
			t.Errorf("Credentials = %q/%q, want operator/s3cret", cfg.AuthUsername, cfg.AuthPassword)
		}
	})

	t.Run("env", func(t *testing.T) {
		t.Setenv("AUTH_USERNAME", "operator")
		t.Setenv("AUTH_PASSWORD", "s3cret")
		cfg, _, err := parseFlags("asynqmon", nil)
		if err != nil {
			t.Fatalf("parseFlags returned error: %v", err)
		}
		if cfg.AuthUsername != "operator" || cfg.AuthPassword != "s3cret" {
			t.Errorf("Credentials = %q/%q, want operator/s3cret", cfg.AuthUsername, cfg.AuthPassword)
		}
	})

	t.Run("bare USERNAME is ignored", func(t *testing.T) {
		t.Setenv("USERNAME", "shell-user")
		t.Setenv("PASSWORD", "shell-password")
		cfg, _, err := parseFlags("asynqmon", nil)
		if err != nil {
			t.Fatalf("parseFlags returned error: %v", err)
		}
		if cfg.AuthUsername != "" || cfg.AuthPassword != "" {
			t.Errorf("Credentials = %q/%q, want none", cfg.AuthUsername, cfg.AuthPassword)
		}
	})
}

func TestParseFlagsSessionSecret(t *testing.T) {
	secret := strings.Repeat("s", 32)
	t.Setenv("AUTH_SESSION_SECRET", secret)
	cfg, _, err := parseFlags("asynqmon", nil)
	if err != nil {
		t.Fatalf("parseFlags returned error: %v", err)
	}
	if cfg.AuthSessionSecret != secret {
		t.Errorf("AuthSessionSecret = %q, want %q", cfg.AuthSessionSecret, secret)
	}
}

func TestParseFlagsSecureCookie(t *testing.T) {
	t.Run("off by default", func(t *testing.T) {
		cfg, _, err := parseFlags("asynqmon", nil)
		if err != nil {
			t.Fatalf("parseFlags returned error: %v", err)
		}
		if cfg.AuthSecureCookie {
			t.Error("AuthSecureCookie = true, want false")
		}
	})

	t.Run("flag", func(t *testing.T) {
		cfg, _, err := parseFlags("asynqmon", []string{"--auth-secure-cookie"})
		if err != nil {
			t.Fatalf("parseFlags returned error: %v", err)
		}
		if !cfg.AuthSecureCookie {
			t.Error("AuthSecureCookie = false, want true")
		}
	})

	t.Run("env", func(t *testing.T) {
		t.Setenv("AUTH_SECURE_COOKIE", "true")
		cfg, _, err := parseFlags("asynqmon", nil)
		if err != nil {
			t.Fatalf("parseFlags returned error: %v", err)
		}
		if !cfg.AuthSecureCookie {
			t.Error("AuthSecureCookie = false, want true")
		}
	})
}

// checkAuthConfig refuses what asynqmon.New would panic on, so main can say
// it without a stack trace.
func TestCheckAuthConfig(t *testing.T) {
	secret := strings.Repeat("s", 32)
	for _, tc := range []struct {
		desc string
		cfg  Config
		ok   bool
	}{
		{"no auth", Config{}, true},
		{"Credentials", Config{AuthUsername: "operator", AuthPassword: "s3cret"}, true},
		{"Credentials and secret", Config{AuthUsername: "operator", AuthPassword: "s3cret", AuthSessionSecret: secret}, true},
		{"username only", Config{AuthUsername: "operator"}, false},
		{"secret without Credentials", Config{AuthSessionSecret: secret}, false},
		{"short secret", Config{AuthUsername: "operator", AuthPassword: "s3cret", AuthSessionSecret: secret[:31]}, false},
		{"Credentials and secure cookie", Config{AuthUsername: "operator", AuthPassword: "s3cret", AuthSecureCookie: true}, true},
		{"secure cookie without Credentials", Config{AuthSecureCookie: true}, false},
	} {
		if err := checkAuthConfig(&tc.cfg); (err == nil) != tc.ok {
			t.Errorf("%s: checkAuthConfig = %v, want ok = %v", tc.desc, err, tc.ok)
		}
	}
}

func TestMakeRedisConnOpt(t *testing.T) {
	var tests = []struct {
		desc string
		cfg  *Config
		want asynq.RedisConnOpt
	}{
		{
			desc: "With address, db number and password",
			cfg: &Config{
				RedisAddr:     "localhost:6380",
				RedisDB:       1,
				RedisPassword: "foo",
			},
			want: asynq.RedisClientOpt{
				Addr:     "localhost:6380",
				DB:       1,
				Password: "foo",
			},
		},
		{
			desc: "With TLS server name",
			cfg: &Config{
				RedisAddr: "localhost:6379",
				RedisTLS:  "foobar",
			},
			want: asynq.RedisClientOpt{
				Addr:      "localhost:6379",
				TLSConfig: &tls.Config{ServerName: "foobar"},
			},
		},
		{
			desc: "With redis URL",
			cfg: &Config{
				RedisURL: "redis://:bar@localhost:6381/2",
			},
			want: asynq.RedisClientOpt{
				Addr:     "localhost:6381",
				DB:       2,
				Password: "bar",
			},
		},
		{
			desc: "With redis-sentinel URL",
			cfg: &Config{
				RedisURL: "redis-sentinel://:secretpassword@localhost:5000,localhost:5001,localhost:5002?master=mymaster",
			},
			want: asynq.RedisFailoverClientOpt{
				MasterName: "mymaster",
				SentinelAddrs: []string{
					"localhost:5000", "localhost:5001", "localhost:5002"},
				// asynq v0.24's ParseRedisURI treats the redis-sentinel:// userinfo
				// password as the sentinel's password, not the master's.
				SentinelPassword: "secretpassword",
			},
		},
		{
			desc: "With cluster nodes",
			cfg: &Config{
				RedisClusterNodes: "localhost:5000,localhost:5001,localhost:5002,localhost:5003,localhost:5004,localhost:5005",
			},
			want: asynq.RedisClusterClientOpt{
				Addrs: []string{
					"localhost:5000", "localhost:5001", "localhost:5002", "localhost:5003", "localhost:5004", "localhost:5005"},
			},
		},
	}

	for _, tc := range tests {
		t.Run(tc.desc, func(t *testing.T) {
			got, err := makeRedisConnOpt(tc.cfg)
			if err != nil {
				t.Fatalf("makeRedisConnOpt returned error: %v", err)
			}

			if diff := cmp.Diff(tc.want, got, cmpopts.IgnoreUnexported(tls.Config{})); diff != "" {
				t.Errorf("diff found: want=%v, got=%v; (-want,+got)\n%s",
					tc.want, got, diff)
			}
		})
	}
}
