#!/bin/sh
# Xcode Cloud runs this right after cloning the repo, before it resolves packages and archives.
# The iOS project needs the web app built and `cap sync` run first: that copies the web build into
# the app and creates ios/App/CapApp-SPM/symlinks, which is machine-specific and not committed.
#
# Set these in the Xcode Cloud workflow (Environment > Environment Variables). None of them is committed.
#   REACT_APP_SUPABASE_ANON_KEY   required, the public anon key (mark it Secret anyway)
# Optional (defaults below are public identifiers):
#   REACT_APP_SUPABASE_URL        the production backend over https, defaults to https://api.giftamizer.com
#   REACT_APP_GOOGLE_WEB_CLIENT_ID, REACT_APP_GOOGLE_IOS_CLIENT_ID, REACT_APP_GOOGLE_NATIVE
# The script writes these into .env (not committed) so the web build and `cap sync` read one source.
set -e

cd "$CI_PRIMARY_REPOSITORY_PATH"

export REACT_APP_SUPABASE_URL="${REACT_APP_SUPABASE_URL:-https://api.giftamizer.com}"

# fail now with a clear message rather than ship an app with no (or a local) backend
if [ -z "$REACT_APP_SUPABASE_ANON_KEY" ]; then
	echo "error: set REACT_APP_SUPABASE_ANON_KEY in the Xcode Cloud workflow" >&2
	exit 1
fi
case "$REACT_APP_SUPABASE_URL" in
	https://*) ;;
	*)
		echo "error: REACT_APP_SUPABASE_URL must be https:// for a store build (got $REACT_APP_SUPABASE_URL)" >&2
		exit 1
		;;
esac

# Native Google sign-in. The iOS client is in the `giftamizer` Google Cloud project; its reversed ID is
# the URL scheme in Info.plist, so both must change together.
export REACT_APP_GOOGLE_NATIVE="${REACT_APP_GOOGLE_NATIVE:-true}"
export REACT_APP_GOOGLE_IOS_CLIENT_ID="${REACT_APP_GOOGLE_IOS_CLIENT_ID:-219912566294-vqd8aic1c4sgdav6nia32av05jpqe0uo.apps.googleusercontent.com}"
export REACT_APP_GOOGLE_WEB_CLIENT_ID="${REACT_APP_GOOGLE_WEB_CLIENT_ID:-219912566294-33apmu8ciuc5mcvsn3khr66l4klhs97v.apps.googleusercontent.com}"

# .env is gitignored, so build it here; the key is never echoed
umask 077
cat > .env <<EOF
REACT_APP_SUPABASE_URL=$REACT_APP_SUPABASE_URL
REACT_APP_SUPABASE_ANON_KEY=$REACT_APP_SUPABASE_ANON_KEY
REACT_APP_GOOGLE_NATIVE=$REACT_APP_GOOGLE_NATIVE
REACT_APP_GOOGLE_IOS_CLIENT_ID=$REACT_APP_GOOGLE_IOS_CLIENT_ID
REACT_APP_GOOGLE_WEB_CLIENT_ID=$REACT_APP_GOOGLE_WEB_CLIENT_ID
EOF

# Xcode Cloud's macOS images have Homebrew but not Node. The Capacitor 9 CLI needs Node 24 or newer.
brew install node@24 || brew install node
if [ -d "$(brew --prefix node@24 2>/dev/null)/bin" ]; then
	export PATH="$(brew --prefix node@24)/bin:$PATH"
fi
node --version

npm ci
npm run build
npx cap sync ios
