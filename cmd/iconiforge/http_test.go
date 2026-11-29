package main

import (
	"context"
	"io"
	"net/http"
	"strings"
	"testing"
)

func TestDownloadsKeepHTTPSAcrossRedirects(t *testing.T) {
	for _, test := range []struct {
		name, start, target string
		wantError           bool
		requests            int
	}{
		{"https redirect", "https://example.org/start", "https://cdn.example.org/source", false, 2},
		{"downgrade", "https://example.org/start", "http://example.org/source", true, 1},
		{"insecure source", "http://example.org/start", "", true, 0},
	} {
		t.Run(test.name, func(t *testing.T) {
			previous := http.DefaultTransport
			t.Cleanup(func() { http.DefaultTransport = previous })
			requests := 0
			http.DefaultTransport = fixtureTransport(func(r *http.Request) (*http.Response, error) {
				requests++
				response := &http.Response{StatusCode: http.StatusOK, Header: make(http.Header), Body: io.NopCloser(strings.NewReader("source bytes"))}
				if r.URL.String() == test.start && test.target != "" {
					response.StatusCode = http.StatusFound
					response.Header.Set("Location", test.target)
				}
				return response, nil
			})
			data, err := getData(context.Background(), test.start)
			if test.wantError {
				if err == nil || !strings.Contains(err.Error(), "HTTPS") || len(data) != 0 {
					t.Fatalf("insecure download returned %q, %v", data, err)
				}
			} else if err != nil || string(data) != "source bytes" {
				t.Fatalf("HTTPS download returned %q, %v", data, err)
			}
			if requests != test.requests {
				t.Fatalf("sent %d requests, want %d", requests, test.requests)
			}
		})
	}
}

func TestDownloadRedirectsRemainBounded(t *testing.T) {
	previous := http.DefaultTransport
	t.Cleanup(func() { http.DefaultTransport = previous })
	requests := 0
	http.DefaultTransport = fixtureTransport(func(r *http.Request) (*http.Response, error) {
		requests++
		return &http.Response{StatusCode: http.StatusFound, Header: http.Header{"Location": {r.URL.String()}}, Body: io.NopCloser(strings.NewReader("redirect"))}, nil
	})
	if _, err := getData(context.Background(), "https://example.org/loop"); err == nil || !strings.Contains(err.Error(), "10 redirects") {
		t.Fatalf("redirect loop was not rejected: %v", err)
	}
	if requests != 10 {
		t.Fatalf("sent %d requests, want 10", requests)
	}
}
