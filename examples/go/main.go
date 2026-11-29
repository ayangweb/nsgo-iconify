package main

import (
	"strconv"

	"github.com/ayangweb/nsgo-iconify/icons/academicons"
	"github.com/ayangweb/nsgo-iconify/icons/akar-icons"
	"github.com/ayangweb/nsgo-iconify/icons/andrsrxn"
	"github.com/ayangweb/nsgo-iconify/icons/ant-design"
	"github.com/ayangweb/nsgo-iconify/icons/arcticons"
	"github.com/ayangweb/nsgo-iconify/icons/at-icons"
	"github.com/ayangweb/nsgo-iconify/icons/basil"
	"github.com/ayangweb/nsgo-iconify/icons/bi"
	"github.com/ayangweb/nsgo-iconify/icons/bitcoin-icons"
	"github.com/ayangweb/nsgo-iconify/icons/boxicons"
	"github.com/ayangweb/nsgo-iconify/icons/bpmn"
	"github.com/ayangweb/nsgo-iconify/icons/brandico"
	"github.com/ayangweb/nsgo-iconify/icons/bx"
	"github.com/ayangweb/nsgo-iconify/icons/bxl"
	"github.com/ayangweb/nsgo-iconify/icons/bxs"
	"github.com/ayangweb/nsgo-iconify/icons/bytesize"
	"github.com/ayangweb/nsgo-iconify/icons/carbon"
	"github.com/ayangweb/nsgo-iconify/icons/catppuccin"
	"github.com/ayangweb/nsgo-iconify/icons/charm"
	"github.com/ayangweb/nsgo-iconify/icons/ci"
	"github.com/ayangweb/nsgo-iconify/icons/cib"
	"github.com/ayangweb/nsgo-iconify/icons/cif"
	"github.com/ayangweb/nsgo-iconify/icons/cil"
	"github.com/ayangweb/nsgo-iconify/icons/circum"
	"github.com/ayangweb/nsgo-iconify/icons/clarity"
	"github.com/ayangweb/nsgo-iconify/icons/codex"
	"github.com/ayangweb/nsgo-iconify/icons/codicon"
	"github.com/ayangweb/nsgo-iconify/icons/coolicons"
	"github.com/ayangweb/nsgo-iconify/icons/covid"
	"github.com/ayangweb/nsgo-iconify/icons/cryptocurrency"
	"github.com/ayangweb/nsgo-iconify/icons/cryptocurrency-color"
	"github.com/ayangweb/nsgo-iconify/icons/cuida"
	"github.com/ayangweb/nsgo-iconify/icons/devicon"
	"github.com/ayangweb/nsgo-iconify/icons/devicon-plain"
	"github.com/ayangweb/nsgo-iconify/icons/dinkie-icons"
	"github.com/ayangweb/nsgo-iconify/icons/doodle-icons"
	"github.com/ayangweb/nsgo-iconify/icons/duo-icons"
	"github.com/ayangweb/nsgo-iconify/icons/ei"
	"github.com/ayangweb/nsgo-iconify/icons/el"
	"github.com/ayangweb/nsgo-iconify/icons/emojione"
	"github.com/ayangweb/nsgo-iconify/icons/emojione-monotone"
	"github.com/ayangweb/nsgo-iconify/icons/emojione-v1"
	"github.com/ayangweb/nsgo-iconify/icons/energy-icons"
	"github.com/ayangweb/nsgo-iconify/icons/entypo"
	"github.com/ayangweb/nsgo-iconify/icons/entypo-social"
	"github.com/ayangweb/nsgo-iconify/icons/eos-icons"
	"github.com/ayangweb/nsgo-iconify/icons/ep"
	"github.com/ayangweb/nsgo-iconify/icons/eva"
	"github.com/ayangweb/nsgo-iconify/icons/evicons"
	"github.com/ayangweb/nsgo-iconify/icons/f7"
	"github.com/ayangweb/nsgo-iconify/icons/fa"
	"github.com/ayangweb/nsgo-iconify/icons/fa-brands"
	"github.com/ayangweb/nsgo-iconify/icons/fa-regular"
	"github.com/ayangweb/nsgo-iconify/icons/fa-solid"
	"github.com/ayangweb/nsgo-iconify/icons/fa6-brands"
	"github.com/ayangweb/nsgo-iconify/icons/fa6-regular"
	"github.com/ayangweb/nsgo-iconify/icons/fa6-solid"
	"github.com/ayangweb/nsgo-iconify/icons/fa7-brands"
	"github.com/ayangweb/nsgo-iconify/icons/fa7-regular"
	"github.com/ayangweb/nsgo-iconify/icons/fa7-solid"
	"github.com/ayangweb/nsgo-iconify/icons/fad"
	"github.com/ayangweb/nsgo-iconify/icons/famicons"
	"github.com/ayangweb/nsgo-iconify/icons/fe"
	"github.com/ayangweb/nsgo-iconify/icons/feather"
	"github.com/ayangweb/nsgo-iconify/icons/file-icons"
	"github.com/ayangweb/nsgo-iconify/icons/flag"
	"github.com/ayangweb/nsgo-iconify/icons/flagpack"
	"github.com/ayangweb/nsgo-iconify/icons/flat-color-icons"
	"github.com/ayangweb/nsgo-iconify/icons/flat-ui"
	"github.com/ayangweb/nsgo-iconify/icons/flowbite"
	"github.com/ayangweb/nsgo-iconify/icons/fluent"
	"github.com/ayangweb/nsgo-iconify/icons/fluent-color"
	"github.com/ayangweb/nsgo-iconify/icons/fluent-emoji"
	"github.com/ayangweb/nsgo-iconify/icons/fluent-emoji-flat"
	"github.com/ayangweb/nsgo-iconify/icons/fluent-emoji-high-contrast"
	"github.com/ayangweb/nsgo-iconify/icons/fluent-mdl2"
	"github.com/ayangweb/nsgo-iconify/icons/fontelico"
	"github.com/ayangweb/nsgo-iconify/icons/fontisto"
	"github.com/ayangweb/nsgo-iconify/icons/formkit"
	"github.com/ayangweb/nsgo-iconify/icons/fxemoji"
	"github.com/ayangweb/nsgo-iconify/icons/game-icons"
	"github.com/ayangweb/nsgo-iconify/icons/garden"
	"github.com/ayangweb/nsgo-iconify/icons/gcp"
	"github.com/ayangweb/nsgo-iconify/icons/geo"
	"github.com/ayangweb/nsgo-iconify/icons/ginetex"
	"github.com/ayangweb/nsgo-iconify/icons/gis"
	"github.com/ayangweb/nsgo-iconify/icons/glyphs"
	"github.com/ayangweb/nsgo-iconify/icons/glyphs-poly"
	"github.com/ayangweb/nsgo-iconify/icons/gravity-ui"
	"github.com/ayangweb/nsgo-iconify/icons/griddy-icons"
	"github.com/ayangweb/nsgo-iconify/icons/grommet-icons"
	"github.com/ayangweb/nsgo-iconify/icons/guidance"
	"github.com/ayangweb/nsgo-iconify/icons/healthicons"
	"github.com/ayangweb/nsgo-iconify/icons/heroicons"
	"github.com/ayangweb/nsgo-iconify/icons/heroicons-outline"
	"github.com/ayangweb/nsgo-iconify/icons/heroicons-solid"
	"github.com/ayangweb/nsgo-iconify/icons/hugeicons"
	"github.com/ayangweb/nsgo-iconify/icons/humbleicons"
	"github.com/ayangweb/nsgo-iconify/icons/ic"
	"github.com/ayangweb/nsgo-iconify/icons/icon-park"
	"github.com/ayangweb/nsgo-iconify/icons/icon-park-outline"
	"github.com/ayangweb/nsgo-iconify/icons/icon-park-solid"
	"github.com/ayangweb/nsgo-iconify/icons/iconamoon"
	"github.com/ayangweb/nsgo-iconify/icons/iconito"
	"github.com/ayangweb/nsgo-iconify/icons/iconmind"
	"github.com/ayangweb/nsgo-iconify/icons/iconoir"
	"github.com/ayangweb/nsgo-iconify/icons/iconoven"
	"github.com/ayangweb/nsgo-iconify/icons/icons8"
	"github.com/ayangweb/nsgo-iconify/icons/ion"
	"github.com/ayangweb/nsgo-iconify/icons/iwwa"
	"github.com/ayangweb/nsgo-iconify/icons/ix"
	"github.com/ayangweb/nsgo-iconify/icons/jam"
	"github.com/ayangweb/nsgo-iconify/icons/k8s"
	"github.com/ayangweb/nsgo-iconify/icons/keyline-icons"
	"github.com/ayangweb/nsgo-iconify/icons/la"
	"github.com/ayangweb/nsgo-iconify/icons/lets-icons"
	"github.com/ayangweb/nsgo-iconify/icons/lineicons"
	"github.com/ayangweb/nsgo-iconify/icons/logos"
	"github.com/ayangweb/nsgo-iconify/icons/ls"
	"github.com/ayangweb/nsgo-iconify/icons/lsicon"
	"github.com/ayangweb/nsgo-iconify/icons/lucide"
	"github.com/ayangweb/nsgo-iconify/icons/lucide-extended"
	"github.com/ayangweb/nsgo-iconify/icons/lucide-lab"
	"github.com/ayangweb/nsgo-iconify/icons/mage"
	"github.com/ayangweb/nsgo-iconify/icons/majesticons"
	"github.com/ayangweb/nsgo-iconify/icons/maki"
	"github.com/ayangweb/nsgo-iconify/icons/map"
	"github.com/ayangweb/nsgo-iconify/icons/material-icon-theme"
	"github.com/ayangweb/nsgo-iconify/icons/material-symbols"
	"github.com/ayangweb/nsgo-iconify/icons/material-symbols-light"
	"github.com/ayangweb/nsgo-iconify/icons/matita"
	"github.com/ayangweb/nsgo-iconify/icons/mdi"
	"github.com/ayangweb/nsgo-iconify/icons/mdi-light"
	"github.com/ayangweb/nsgo-iconify/icons/medical-icon"
	"github.com/ayangweb/nsgo-iconify/icons/memory"
	"github.com/ayangweb/nsgo-iconify/icons/meteocons"
	"github.com/ayangweb/nsgo-iconify/icons/meteor-icons"
	"github.com/ayangweb/nsgo-iconify/icons/mi"
	"github.com/ayangweb/nsgo-iconify/icons/mingcute"
	"github.com/ayangweb/nsgo-iconify/icons/mono-icons"
	"github.com/ayangweb/nsgo-iconify/icons/mynaui"
	"github.com/ayangweb/nsgo-iconify/icons/nimbus"
	"github.com/ayangweb/nsgo-iconify/icons/nonicons"
	"github.com/ayangweb/nsgo-iconify/icons/noto"
	"github.com/ayangweb/nsgo-iconify/icons/noto-v1"
	"github.com/ayangweb/nsgo-iconify/icons/nrk"
	"github.com/ayangweb/nsgo-iconify/icons/octicon"
	"github.com/ayangweb/nsgo-iconify/icons/oi"
	"github.com/ayangweb/nsgo-iconify/icons/ooui"
	"github.com/ayangweb/nsgo-iconify/icons/openmoji"
	"github.com/ayangweb/nsgo-iconify/icons/osmic"
	"github.com/ayangweb/nsgo-iconify/icons/oui"
	"github.com/ayangweb/nsgo-iconify/icons/pajamas"
	"github.com/ayangweb/nsgo-iconify/icons/pepicons"
	"github.com/ayangweb/nsgo-iconify/icons/pepicons-pencil"
	"github.com/ayangweb/nsgo-iconify/icons/pepicons-pop"
	"github.com/ayangweb/nsgo-iconify/icons/pepicons-print"
	"github.com/ayangweb/nsgo-iconify/icons/ph"
	"github.com/ayangweb/nsgo-iconify/icons/picon"
	"github.com/ayangweb/nsgo-iconify/icons/pinhead"
	"github.com/ayangweb/nsgo-iconify/icons/pixel"
	"github.com/ayangweb/nsgo-iconify/icons/pixelarticons"
	"github.com/ayangweb/nsgo-iconify/icons/prime"
	"github.com/ayangweb/nsgo-iconify/icons/proicons"
	"github.com/ayangweb/nsgo-iconify/icons/qlementine-icons"
	"github.com/ayangweb/nsgo-iconify/icons/quill"
	"github.com/ayangweb/nsgo-iconify/icons/radix-icons"
	"github.com/ayangweb/nsgo-iconify/icons/reicon"
	"github.com/ayangweb/nsgo-iconify/icons/ri"
	"github.com/ayangweb/nsgo-iconify/icons/rivet-icons"
	"github.com/ayangweb/nsgo-iconify/icons/roentgen"
	"github.com/ayangweb/nsgo-iconify/icons/selfhst"
	"github.com/ayangweb/nsgo-iconify/icons/si"
	"github.com/ayangweb/nsgo-iconify/icons/si-glyph"
	"github.com/ayangweb/nsgo-iconify/icons/sidekickicons"
	"github.com/ayangweb/nsgo-iconify/icons/simple-icons"
	"github.com/ayangweb/nsgo-iconify/icons/simple-line-icons"
	"github.com/ayangweb/nsgo-iconify/icons/skill-icons"
	"github.com/ayangweb/nsgo-iconify/icons/solar"
	"github.com/ayangweb/nsgo-iconify/icons/stash"
	"github.com/ayangweb/nsgo-iconify/icons/streamline"
	"github.com/ayangweb/nsgo-iconify/icons/streamline-block"
	"github.com/ayangweb/nsgo-iconify/icons/streamline-color"
	"github.com/ayangweb/nsgo-iconify/icons/streamline-cyber-color"
	"github.com/ayangweb/nsgo-iconify/icons/streamline-emojis"
	"github.com/ayangweb/nsgo-iconify/icons/streamline-flex"
	"github.com/ayangweb/nsgo-iconify/icons/streamline-flex-color"
	"github.com/ayangweb/nsgo-iconify/icons/streamline-freehand"
	"github.com/ayangweb/nsgo-iconify/icons/streamline-freehand-color"
	"github.com/ayangweb/nsgo-iconify/icons/streamline-kameleon-color"
	"github.com/ayangweb/nsgo-iconify/icons/streamline-logos"
	"github.com/ayangweb/nsgo-iconify/icons/streamline-memes"
	"github.com/ayangweb/nsgo-iconify/icons/streamline-pixel"
	"github.com/ayangweb/nsgo-iconify/icons/streamline-plump"
	"github.com/ayangweb/nsgo-iconify/icons/streamline-plump-color"
	"github.com/ayangweb/nsgo-iconify/icons/streamline-sharp"
	"github.com/ayangweb/nsgo-iconify/icons/streamline-sharp-color"
	"github.com/ayangweb/nsgo-iconify/icons/streamline-stickies-color"
	"github.com/ayangweb/nsgo-iconify/icons/streamline-ultimate"
	"github.com/ayangweb/nsgo-iconify/icons/streamline-ultimate-color"
	"github.com/ayangweb/nsgo-iconify/icons/struq"
	"github.com/ayangweb/nsgo-iconify/icons/subway"
	"github.com/ayangweb/nsgo-iconify/icons/system-uicons"
	"github.com/ayangweb/nsgo-iconify/icons/tabler"
	"github.com/ayangweb/nsgo-iconify/icons/tabler-flags"
	"github.com/ayangweb/nsgo-iconify/icons/tdesign"
	"github.com/ayangweb/nsgo-iconify/icons/teenyicons"
	"github.com/ayangweb/nsgo-iconify/icons/temaki"
	"github.com/ayangweb/nsgo-iconify/icons/thesvg"
	"github.com/ayangweb/nsgo-iconify/icons/thesvg-color"
	"github.com/ayangweb/nsgo-iconify/icons/token"
	"github.com/ayangweb/nsgo-iconify/icons/token-branded"
	"github.com/ayangweb/nsgo-iconify/icons/topcoat"
	"github.com/ayangweb/nsgo-iconify/icons/twemoji"
	"github.com/ayangweb/nsgo-iconify/icons/typcn"
	"github.com/ayangweb/nsgo-iconify/icons/uil"
	"github.com/ayangweb/nsgo-iconify/icons/uim"
	"github.com/ayangweb/nsgo-iconify/icons/uis"
	"github.com/ayangweb/nsgo-iconify/icons/uit"
	"github.com/ayangweb/nsgo-iconify/icons/uiw"
	"github.com/ayangweb/nsgo-iconify/icons/uix"
	"github.com/ayangweb/nsgo-iconify/icons/uix-solid"
	"github.com/ayangweb/nsgo-iconify/icons/vaadin"
	"github.com/ayangweb/nsgo-iconify/icons/vadivam"
	"github.com/ayangweb/nsgo-iconify/icons/vs"
	"github.com/ayangweb/nsgo-iconify/icons/vscode-icons"
	"github.com/ayangweb/nsgo-iconify/icons/websymbol"
	"github.com/ayangweb/nsgo-iconify/icons/whh"
	"github.com/ayangweb/nsgo-iconify/icons/wi"
	"github.com/ayangweb/nsgo-iconify/icons/withicons"
	"github.com/ayangweb/nsgo-iconify/icons/withicons-anime"
	"github.com/ayangweb/nsgo-iconify/icons/withicons-bauhaus"
	"github.com/ayangweb/nsgo-iconify/icons/withicons-bento"
	"github.com/ayangweb/nsgo-iconify/icons/withicons-brutal"
	"github.com/ayangweb/nsgo-iconify/icons/withicons-christmas"
	"github.com/ayangweb/nsgo-iconify/icons/withicons-chrome"
	"github.com/ayangweb/nsgo-iconify/icons/withicons-clay"
	"github.com/ayangweb/nsgo-iconify/icons/withicons-coquette"
	"github.com/ayangweb/nsgo-iconify/icons/withicons-dock"
	"github.com/ayangweb/nsgo-iconify/icons/withicons-glass"
	"github.com/ayangweb/nsgo-iconify/icons/withicons-gothic"
	"github.com/ayangweb/nsgo-iconify/icons/withicons-halloween"
	"github.com/ayangweb/nsgo-iconify/icons/withicons-kawaii"
	"github.com/ayangweb/nsgo-iconify/icons/withicons-liquid"
	"github.com/ayangweb/nsgo-iconify/icons/withicons-lunar"
	"github.com/ayangweb/nsgo-iconify/icons/withicons-luxe"
	"github.com/ayangweb/nsgo-iconify/icons/withicons-pastel"
	"github.com/ayangweb/nsgo-iconify/icons/withicons-plush"
	"github.com/ayangweb/nsgo-iconify/icons/withicons-rangoli"
	"github.com/ayangweb/nsgo-iconify/icons/withicons-retro"
	"github.com/ayangweb/nsgo-iconify/icons/withicons-skeuo"
	"github.com/ayangweb/nsgo-iconify/icons/withicons-soft3d"
	"github.com/ayangweb/nsgo-iconify/icons/withicons-sticker"
	"github.com/ayangweb/nsgo-iconify/icons/withicons-suite"
	"github.com/ayangweb/nsgo-iconify/icons/withicons-utsav"
	"github.com/ayangweb/nsgo-iconify/icons/withicons-valentine"
	"github.com/ayangweb/nsgo-iconify/icons/xero-emoji"
	"github.com/ayangweb/nsgo-iconify/icons/zmdi"
	"github.com/ayangweb/nsgo-iconify/icons/zondicons"

	"github.com/nsgo-dev/nsgo"
	"github.com/nsgo-dev/nsgo/core"
)

// showcase is one integrated collection and the representative icon this page
// draws for it.
type showcase struct {
	collection string
	prefix     string
	icon       string
	svg        *core.SVG
}

// showcases lists every checked-in icon pack with one representative icon, so
// the whole library can be compared at a glance. Keep one entry per icons/<prefix>
// module; the order is the alphabetical order of the collection names.
var showcases = []showcase{
	{"@icons", "at-icons", "magnifying-glass", aticons.MagnifyingGlass()},
	{"Academicons", "academicons", "google-scholar", academicons.GoogleScholar()},
	{"Akar Icons", "akar-icons", "search", akaricons.Search()},
	{"andrsrxn/icons", "andrsrxn", "search", andrsrxn.Search()},
	{"Ant Design Icons", "ant-design", "search", antdesign.Search()},
	{"Arcticons", "arcticons", "magnifier", arcticons.Magnifier()},
	{"Basil", "basil", "add-outline", basil.AddOutline()},
	{"Bitcoin Icons", "bitcoin-icons", "address-book-filled", bitcoinicons.AddressBookFilled()},
	{"Bootstrap Icons", "bi", "search", bi.Search()},
	{"Boxicons", "boxicons", "search", boxicons.Search()},
	{"Boxicons Brands", "bxl", "github", bxl.Github()},
	{"BoxIcons v2", "bx", "search", bx.Search()},
	{"BoxIcons v2 Solid", "bxs", "search", bxs.Search()},
	{"BPMN", "bpmn", "ad-hoc-marker", bpmn.AdHocMarker()},
	{"Brandico", "brandico", "github", brandico.Github()},
	{"Bytesize Icons", "bytesize", "search", bytesize.Search()},
	{"Carbon", "carbon", "search", carbon.Search()},
	{"Catppuccin Icons", "catppuccin", "search", catppuccin.Search()},
	{"Charm Icons", "charm", "search", charm.Search()},
	{"Circum Icons", "circum", "search", circum.Search()},
	{"Clarity", "clarity", "search-line", clarity.SearchLine()},
	{"CodeX Icons", "codex", "search", codex.Search()},
	{"Codicons", "codicon", "search", codicon.Search()},
	{"coolicons", "coolicons", "search", coolicons.Search()},
	{"coolicons v4", "ci", "search", ci.Search()},
	{"CoreUI Brands", "cib", "github", cib.Github()},
	{"CoreUI Flags", "cif", "ad", cif.Ad()},
	{"CoreUI Free", "cil", "search", cil.Search()},
	{"Covid Icons", "covid", "covid-19-virus-pandemic-1", covid.Covid_19VirusPandemic_1()},
	{"Cryptocurrency Color Icons", "cryptocurrency-color", "0xbtc", cryptocurrencycolor.Icon__0xbtc()},
	{"Cryptocurrency Icons", "cryptocurrency", "btc", cryptocurrency.Btc()},
	{"Cuida Icons", "cuida", "search-outline", cuida.SearchOutline()},
	{"Cyber color icons", "streamline-cyber-color", "3d-sync", streamlinecybercolor.Icon__3dSync()},
	{"Devicon", "devicon", "github", devicon.Github()},
	{"Devicon Plain", "devicon-plain", "3dsmax", deviconplain.Icon__3dsmax()},
	{"Dinkie Icons", "dinkie-icons", "gear", dinkieicons.Gear()},
	{"Duoicons", "duo-icons", "sun", duoicons.Sun()},
	{"Element Plus", "ep", "search", ep.Search()},
	{"Elusive Icons", "el", "search", el.Search()},
	{"Emoji One (Colored)", "emojione", "house", emojione.House()},
	{"Emoji One (Monotone)", "emojione-monotone", "grinning-face", emojionemonotone.GrinningFace()},
	{"Emoji One (v1)", "emojione-v1", "house", emojionev1.House()},
	{"Energy Icons", "energy-icons", "search-20", energyicons.Search_20()},
	{"Entypo+", "entypo", "magnifying-glass", entypo.MagnifyingGlass()},
	{"Entypo+ Social", "entypo-social", "github", entyposocial.Github()},
	{"EOS Icons", "eos-icons", "3d-print", eosicons.Icon__3dPrint()},
	{"Eva Icons", "eva", "search-outline", eva.SearchOutline()},
	{"EVicons", "evicons", "charging-station", evicons.ChargingStation()},
	{"Evil Icons", "ei", "search", ei.Search()},
	{"Famicons", "famicons", "search", famicons.Search()},
	{"Feather Icon", "fe", "search", fe.Search()},
	{"Feather Icons", "feather", "search", feather.Search()},
	{"File Icons", "file-icons", "image", fileicons.Image()},
	{"Firefox OS Emoji", "fxemoji", "star", fxemoji.Star()},
	{"Flag Icons", "flag", "ac-1x1", flag.Ac_1x1()},
	{"Flagpack", "flagpack", "ad", flagpack.Ad()},
	{"Flat Color Icons", "flat-color-icons", "home", flatcoloricons.Home()},
	{"Flat UI Icons", "flat-ui", "settings", flatui.Settings()},
	{"Flex color icons", "streamline-flex-color", "magnifying-glass", streamlineflexcolor.MagnifyingGlass()},
	{"Flex free icons", "streamline-flex", "magnifying-glass", streamlineflex.MagnifyingGlass()},
	{"Flowbite Icons", "flowbite", "add-column-after-outline", flowbite.AddColumnAfterOutline()},
	{"Fluent Emoji", "fluent-emoji", "angry-face", fluentemoji.AngryFace()},
	{"Fluent Emoji Flat", "fluent-emoji-flat", "house", fluentemojiflat.House()},
	{"Fluent Emoji High Contrast", "fluent-emoji-high-contrast", "house", fluentemojihighcontrast.House()},
	{"Fluent UI MDL2", "fluent-mdl2", "search", fluentmdl2.Search()},
	{"Fluent UI System Color Icons", "fluent-color", "add-circle-16", fluentcolor.AddCircle_16()},
	{"Fluent UI System Icons", "fluent", "search-32-light", fluent.Search_32Light()},
	{"Font Awesome 4", "fa", "search", fa.Search()},
	{"Font Awesome 5 Brands", "fa-brands", "github", fabrands.Github()},
	{"Font Awesome 5 Regular", "fa-regular", "star", faregular.Star()},
	{"Font Awesome 5 Solid", "fa-solid", "search", fasolid.Search()},
	{"Font Awesome 6 Brands", "fa6-brands", "github", fa6brands.Github()},
	{"Font Awesome 6 Regular", "fa6-regular", "star", fa6regular.Star()},
	{"Font Awesome 6 Solid", "fa6-solid", "magnifying-glass", fa6solid.MagnifyingGlass()},
	{"Font Awesome Brands", "fa7-brands", "github", fa7brands.Github()},
	{"Font Awesome Regular", "fa7-regular", "star", fa7regular.Star()},
	{"Font Awesome Solid", "fa7-solid", "search", fa7solid.Search()},
	{"Font-GIS", "gis", "search-map", gis.SearchMap()},
	{"FontAudio", "fad", "cpu", fad.Cpu()},
	{"Fontelico", "fontelico", "emo-happy", fontelico.EmoHappy()},
	{"Fontisto", "fontisto", "search", fontisto.Search()},
	{"FormKit Icons", "formkit", "search", formkit.Search()},
	{"Framework7 Icons", "f7", "search", f7.Search()},
	{"Freehand color icons", "streamline-freehand-color", "search-magnifier", streamlinefreehandcolor.SearchMagnifier()},
	{"Freehand free icons", "streamline-freehand", "search-magnifier", streamlinefreehand.SearchMagnifier()},
	{"Game Icons", "game-icons", "magnifying-glass", gameicons.MagnifyingGlass()},
	{"Garden SVG Icons", "garden", "search-26", garden.Search_26()},
	{"GeoGlyphs", "geo", "ui-earth-east", geo.UiEarthEast()},
	{"Ginetex Care Symbols", "ginetex", "hand-wash-ambient-temperature", ginetex.HandWashAmbientTemperature()},
	{"Gitlab SVGs", "pajamas", "search", pajamas.Search()},
	{"Glyphs", "glyphs", "search", glyphs.Search()},
	{"Glyphs Poly", "glyphs-poly", "search", glyphspoly.Search()},
	{"Google Cloud Icons", "gcp", "home", gcp.Home()},
	{"Google Material Icons", "ic", "search", ic.Search()},
	{"Gravity UI Icons", "gravity-ui", "magnifier", gravityui.Magnifier()},
	{"Griddy Icons", "griddy-icons", "search", griddyicons.Search()},
	{"Grommet Icons", "grommet-icons", "search", grommeticons.Search()},
	{"Guidance", "guidance", "search", guidance.Search()},
	{"Health Icons", "healthicons", "magnifying-glass", healthicons.MagnifyingGlass()},
	{"HeroIcons", "heroicons", "magnifying-glass", heroicons.MagnifyingGlass()},
	{"HeroIcons v1 Outline", "heroicons-outline", "search", heroiconsoutline.Search()},
	{"HeroIcons v1 Solid", "heroicons-solid", "search", heroiconssolid.Search()},
	{"Huge Icons", "hugeicons", "search-x", hugeicons.SearchX()},
	{"Humbleicons", "humbleicons", "search", humbleicons.Search()},
	{"IconaMoon", "iconamoon", "search", iconamoon.Search()},
	{"Iconito Food", "iconito", "apple", iconito.Apple()},
	{"IconMind", "iconmind", "search-duotone-bold", iconmind.SearchDuotoneBold()},
	{"Iconoir", "iconoir", "search", iconoir.Search()},
	{"IconOven", "iconoven", "bell", iconoven.Bell()},
	{"IconPark", "icon-park", "search", iconpark.Search()},
	{"IconPark Outline", "icon-park-outline", "search", iconparkoutline.Search()},
	{"IconPark Solid", "icon-park-solid", "apple", iconparksolid.Apple()},
	{"Icons8 Windows 10 Icons", "icons8", "search", icons8.Search()},
	{"Innowatio Font", "iwwa", "search", iwwa.Search()},
	{"IonIcons", "ion", "search", ion.Search()},
	{"Jam Icons", "jam", "search", jam.Search()},
	{"Kameleon color icons", "streamline-kameleon-color", "aid-kit", streamlinekameleoncolor.AidKit()},
	{"Keyline Icons", "keyline-icons", "search", keylineicons.Search()},
	{"Kubernetes Icons", "k8s", "api-server", k8s.ApiServer()},
	{"Lets Icons", "lets-icons", "search", letsicons.Search()},
	{"Ligature Symbols", "ls", "search", ls.Search()},
	{"Line Awesome", "la", "search", la.Search()},
	{"Lineicons", "lineicons", "search", lineicons.Search()},
	{"Logos free icons", "streamline-logos", "apple-logo", streamlinelogos.AppleLogo()},
	{"Lsicon", "lsicon", "add-chat-filled", lsicon.AddChatFilled()},
	{"Lucide", "lucide", "search", lucide.Search()},
	{"Lucide Extended", "lucide-extended", "search-filled", lucideextended.SearchFilled()},
	{"Lucide Lab", "lucide-lab", "house", lucidelab.House()},
	{"Mage Icons", "mage", "search", mage.Search()},
	{"Majesticons", "majesticons", "search", majesticons.Search()},
	{"Maki", "maki", "home", maki.Home()},
	{"Map Icons", "map", "search", setmap.Search()},
	{"Material Design Iconic Font", "zmdi", "search", zmdi.Search()},
	{"Material Design Icons", "mdi", "search", mdi.Search()},
	{"Material Design Light", "mdi-light", "magnify", mdilight.Magnify()},
	{"Material Icon Theme", "material-icon-theme", "search", materialicontheme.Search()},
	{"Material Symbols", "material-symbols", "search", materialsymbols.Search()},
	{"Material Symbols Light", "material-symbols-light", "search", materialsymbolslight.Search()},
	{"Matita", "matita", "search", matita.Search()},
	{"Medical Icons", "medical-icon", "cardiology", medicalicon.Cardiology()},
	{"Memes", "streamline-memes", "all-the-things-meme", streamlinememes.AllTheThingsMeme()},
	{"Memory Icons", "memory", "search", memory.Search()},
	{"Meteocons", "meteocons", "moon-first-quarter", meteocons.MoonFirstQuarter()},
	{"Meteor Icons", "meteor-icons", "search", meteoricons.Search()},
	{"MingCute Icon", "mingcute", "a-arrow-down-fill", mingcute.AArrowDownFill()},
	{"Mono Icons", "mi", "search", mi.Search()},
	{"Mono Icons", "mono-icons", "search", monoicons.Search()},
	{"Myna UI Icons", "mynaui", "search", mynaui.Search()},
	{"Nimbus", "nimbus", "search", nimbus.Search()},
	{"Nonicons", "nonicons", "typescript-16", nonicons.Typescript_16()},
	{"Noto Emoji", "noto", "house", noto.House()},
	{"Noto Emoji (v1)", "noto-v1", "house", notov1.House()},
	{"NRK Core Icons", "nrk", "search", nrk.Search()},
	{"Octicons", "octicon", "search", octicon.Search()},
	{"OOUI", "ooui", "search", ooui.Search()},
	{"Open Iconic", "oi", "magnifying-glass", oi.MagnifyingGlass()},
	{"OpenMoji", "openmoji", "github", openmoji.Github()},
	{"OpenSearch UI", "oui", "search", oui.Search()},
	{"Oreo Doodle Icons", "doodle-icons", "search", doodleicons.Search()},
	{"OSM Icons", "osmic", "bank-14", osmic.Bank_14()},
	{"Pepicons", "pepicons", "house", pepicons.House()},
	{"Pepicons Pencil", "pepicons-pencil", "house", pepiconspencil.House()},
	{"Pepicons Pop!", "pepicons-pop", "house", pepiconspop.House()},
	{"Pepicons Print", "pepicons-print", "house", pepiconsprint.House()},
	{"Phosphor", "ph", "magnifying-glass", ph.MagnifyingGlass()},
	{"Pico-icon", "picon", "magnifier", picon.Magnifier()},
	{"Pinhead Map Icons", "pinhead", "magnifying-glass", pinhead.MagnifyingGlass()},
	{"Pixel free icons", "streamline-pixel", "search-user", streamlinepixel.SearchUser()},
	{"Pixel Icon", "pixel", "search", pixel.Search()},
	{"Pixelarticons", "pixelarticons", "search", pixelarticons.Search()},
	{"Plump color icons", "streamline-plump-color", "search-visual", streamlineplumpcolor.SearchVisual()},
	{"Plump free icons", "streamline-plump", "search-visual", streamlineplump.SearchVisual()},
	{"Prime Icons", "prime", "search", prime.Search()},
	{"ProIcons", "proicons", "search", proicons.Search()},
	{"Qlementine Icons", "qlementine-icons", "accessibility-16", qlementineicons.Accessibility_16()},
	{"Quill Icons", "quill", "search", quill.Search()},
	{"Radix Icons", "radix-icons", "magnifying-glass", radixicons.MagnifyingGlass()},
	{"Reicon", "reicon", "search", reicon.Search()},
	{"Remix Icon", "ri", "search-line", ri.SearchLine()},
	{"Rivet Icons", "rivet-icons", "magnifying-glass", riveticons.MagnifyingGlass()},
	{"Röntgen", "roentgen", "globe", roentgen.Globe()},
	{"Sargam Icons", "si", "actions-duotone", si.ActionsDuotone()},
	{"selfh.st/icons", "selfhst", "github", selfhst.Github()},
	{"Sharp color icons", "streamline-sharp-color", "magnifying-glass", streamlinesharpcolor.MagnifyingGlass()},
	{"Sharp free icons", "streamline-sharp", "magnifying-glass", streamlinesharp.MagnifyingGlass()},
	{"SidekickIcons", "sidekickicons", "calendar-check", sidekickicons.CalendarCheck()},
	{"Siemens Industrial Experience Icons", "ix", "search", ix.Search()},
	{"Simple Icons", "simple-icons", "github", simpleicons.Github()},
	{"Simple line icons", "simple-line-icons", "magnifier", simplelineicons.Magnifier()},
	{"Skill Icons", "skill-icons", "ableton-dark", skillicons.AbletonDark()},
	{"SmartIcons Glyph", "si-glyph", "magnifier", siglyph.Magnifier()},
	{"Solar", "solar", "4k-bold", solar.Icon__4kBold()},
	{"Stash Icons", "stash", "search", stash.Search()},
	{"Stickies color icons", "streamline-stickies-color", "shop-store-duo", streamlinestickiescolor.ShopStoreDuo()},
	{"Streamline", "streamline", "magnifying-glass", streamline.MagnifyingGlass()},
	{"Streamline Block", "streamline-block", "arrowheads-down", streamlineblock.ArrowheadsDown()},
	{"Streamline color", "streamline-color", "magnifying-glass", streamlinecolor.MagnifyingGlass()},
	{"Streamline Emojis", "streamline-emojis", "grinning-face", streamlineemojis.GrinningFace()},
	{"Subway Icon Set", "subway", "search", subway.Search()},
	{"SVG Logos", "logos", "github", logos.Github()},
	{"System UIcons", "system-uicons", "search", systemuicons.Search()},
	{"Tabler Flags", "tabler-flags", "china", tablerflags.China()},
	{"Tabler Icons", "tabler", "search", tabler.Search()},
	{"TDesign Icons", "tdesign", "search", tdesign.Search()},
	{"Temaki", "temaki", "airport", temaki.Airport()},
	{"theSVG", "thesvg", "github", thesvg.Github()},
	{"theSVG Color", "thesvg-color", "01dotai", thesvgcolor.Icon__01dotai()},
	{"TopCoat Icons", "topcoat", "search", topcoat.Search()},
	{"Twitter Emoji", "twemoji", "house", twemoji.House()},
	{"Typicons", "typcn", "home", typcn.Home()},
	{"uiw icons", "uiw", "search", uiw.Search()},
	{"UIX Icons Regular", "uix", "search", uix.Search()},
	{"UIX Icons Solid", "uix-solid", "search", uixsolid.Search()},
	{"Ultimate color icons", "streamline-ultimate-color", "ab-testing-monitors", streamlineultimatecolor.AbTestingMonitors()},
	{"Ultimate free icons", "streamline-ultimate", "a11y-accessibility-disability", streamlineultimate.A11yAccessibilityDisability()},
	{"Unicons", "uil", "search", uil.Search()},
	{"Unicons Monochrome", "uim", "star", uim.Star()},
	{"Unicons Solid", "uis", "star", uis.Star()},
	{"Unicons Thin Line", "uit", "star", uit.Star()},
	{"Vaadin Icons", "vaadin", "search", vaadin.Search()},
	{"Vadivam", "vadivam", "search", vadivam.Search()},
	{"Vesper Icons", "vs", "globe", vs.Globe()},
	{"VSCode Icons", "vscode-icons", "default-file", vscodeicons.DefaultFile()},
	{"Weather Icons", "wi", "day-sunny", wi.DaySunny()},
	{"Web Symbols Liga", "websymbol", "search", websymbol.Search()},
	{"Web3 Icons", "token", "0x0", token.Icon__0x0()},
	{"Web3 Icons Branded", "token-branded", "0x0", tokenbranded.Icon__0x0()},
	{"WebHostingHub Glyphs", "whh", "magnifier", whh.Magnifier()},
	{"with icons", "withicons", "search", withicons.Search()},
	{"with icons Anime", "withicons-anime", "search", withiconsanime.Search()},
	{"with icons Bauhaus", "withicons-bauhaus", "search", withiconsbauhaus.Search()},
	{"with icons Bento", "withicons-bento", "search", withiconsbento.Search()},
	{"with icons Brutal", "withicons-brutal", "search", withiconsbrutal.Search()},
	{"with icons Christmas", "withicons-christmas", "search", withiconschristmas.Search()},
	{"with icons Chrome", "withicons-chrome", "search", withiconschrome.Search()},
	{"with icons Clay", "withicons-clay", "search", withiconsclay.Search()},
	{"with icons Coquette", "withicons-coquette", "search", withiconscoquette.Search()},
	{"with icons Cunar", "withicons-lunar", "search", withiconslunar.Search()},
	{"with icons Dock", "withicons-dock", "search", withiconsdock.Search()},
	{"with icons Glass", "withicons-glass", "search", withiconsglass.Search()},
	{"with icons Gothic", "withicons-gothic", "search", withiconsgothic.Search()},
	{"with icons Halloween", "withicons-halloween", "search", withiconshalloween.Search()},
	{"with icons Kawaii", "withicons-kawaii", "search", withiconskawaii.Search()},
	{"with icons Liquid", "withicons-liquid", "search", withiconsliquid.Search()},
	{"with icons Luxe", "withicons-luxe", "search", withiconsluxe.Search()},
	{"with icons Pastel", "withicons-pastel", "search", withiconspastel.Search()},
	{"with icons Plush", "withicons-plush", "search", withiconsplush.Search()},
	{"with icons Rangoli", "withicons-rangoli", "search", withiconsrangoli.Search()},
	{"with icons Retro", "withicons-retro", "search", withiconsretro.Search()},
	{"with icons Skeuo", "withicons-skeuo", "search", withiconsskeuo.Search()},
	{"with icons Soft 3D", "withicons-soft3d", "search", withiconssoft3d.Search()},
	{"with icons Sticker", "withicons-sticker", "search", withiconssticker.Search()},
	{"with icons Suite", "withicons-suite", "search", withiconssuite.Search()},
	{"with icons Utsav", "withicons-utsav", "search", withiconsutsav.Search()},
	{"with icons Valentine", "withicons-valentine", "search", withiconsvalentine.Search()},
	{"Xero Emoji", "xero-emoji", "house", xeroemoji.House()},
	{"Zondicons", "zondicons", "search", zondicons.Search()},
	{"Teenyicons", "teenyicons", "search-outline", teenyicons.SearchOutline()},
	{"Struq Icons", "struq", "search", struq.Search()},
}

func main() { nsgo.Run(Root, nsgo.WindowSize(1240, 860)) }

func Root(*core.Scope) core.Node {
	return core.Scroll{
		Style: core.Style{Background: core.RGB(0xf5f6f8)},
		Children: []core.Node{
			core.View{
				Style: core.Style{
					Direction: core.Column,
					Padding:   core.All(24),
					Gap:       16,
					Width:     core.Pct(100),
				},
				Children: []core.Node{
					core.Text{
						Content: "NSGo Iconify · " + strconv.Itoa(len(showcases)) + " icon sets",
						Style: core.Style{
							FontSize:   22,
							FontWeight: core.FontWeightBold,
							Color:      core.RGB(0x0f172a),
						},
					},
					core.Text{
						Content: "每个图标集只展示一个有代表性的图标，卡片下方标注图标集名称与图标名称（前缀 · 图标名）；所有卡片尺寸一致，便于横向对比各图标集的渲染效果。",
						Style: core.Style{
							FontSize: 13,
							Color:    core.RGB(0x64748b),
						},
					},
					core.View{
						Style: core.Style{
							Display:             core.DisplayGrid,
							GridTemplateColumns: "repeat(auto-fill, minmax(184px, 1fr))",
							Gap:                 12,
							Width:               core.Pct(100),
						},
						Children: cards(),
					},
				},
			},
		},
	}
}

func cards() []core.Node {
	nodes := make([]core.Node, 0, len(showcases))
	for _, s := range showcases {
		nodes = append(nodes, card(s))
	}
	return nodes
}

func card(s showcase) core.Node {
	return core.View{
		Style: core.Style{
			Direction:      core.Column,
			AlignItems:     core.AlignCenter,
			JustifyContent: core.JustifyCenter,
			Gap:            6,
			Padding:        core.All(12),
			Height:         core.Pt(148),
			Background:     core.RGB(0xffffff),
			BorderWidth:    1,
			BorderColor:    core.RGB(0xe2e8f0),
			CornerRadius:   12,
		},
		Children: []core.Node{
			core.Icon{
				SVG:   s.svg,
				Label: s.collection + " " + s.icon,
				Style: core.Style{FontSize: 30, Color: core.RGB(0x111827)},
			},
			core.Text{
				Content:  s.collection,
				MaxLines: 2,
				Style: core.Style{
					FontSize:   12,
					FontWeight: core.FontWeightBold,
					Color:      core.RGB(0x111827),
					TextAlign:  core.TextAlignCenter,
				},
			},
			core.Text{
				Content:  s.prefix + " · " + s.icon,
				MaxLines: 2,
				Style: core.Style{
					FontSize:  10,
					Color:     core.RGB(0x64748b),
					TextAlign: core.TextAlignCenter,
				},
			},
		},
	}
}
