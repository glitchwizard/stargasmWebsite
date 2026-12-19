import React, {Component} from 'react';
import './App.css';
import Particles from 'react-particles-js';
import stargasmLogo from '../src/assets/2018-02-18---Stargasm-logo2_02.png';
import particleConfig from './assets/particlesjs-config.json';
import YouTube from 'react-youtube';
import pauseButton from './assets/pauseButton.svg';
import playButton from './assets/playButton.svg';
import Header from './components/Header/Header';

// Serve these SVGs as files because their XML namespaces aren't valid JSX.
const muteButton = `${process.env.PUBLIC_URL}/assets/muteIcon.svg`;
const unMuteButton = `${process.env.PUBLIC_URL}/assets/speakerIcon.svg`;

class App extends Component {
  constructor(props) {
    super(props);

    this.state = {
      volume: 20,
      isPlaying: false,
      compactLogo: false,
      player: null,
      muteButtonToggle: unMuteButton
    };

    this._onReady = this._onReady.bind(this);
    this.toggleMute = this.toggleMute.bind(this);
    this.handleVolume = this.handleVolume.bind(this);
    this.togglePlay = this.togglePlay.bind(this);
  }

  handleVolume(event) {
    this.setState({volume: event.target.value});
    this.state.player.setVolume(event.target.value);
  }


  _onReady(event) {
    const player = event.target;
    this.setState({player});
    player.playVideo();
    player.setVolume(this.state.volume);
  }

  toggleMute() {
    if (this.state.player.isMuted()) {
      this.setState({muteButtonToggle: unMuteButton});
      this.state.player.unMute();
    } else {
      this.setState({muteButtonToggle: muteButton});
      this.state.player.mute();
    }
  }

  togglePlay() {
    const {player, isPlaying} = this.state;
    if (!player) return;
    if (isPlaying) {
      player.pauseVideo();
    } else {
      player.playVideo();
    }
  }


  render() {

    const youTubeOptions = {
      height: '100%',
      width: '100%',
      playerVars: {
        autoplay: 1,
        controls: 0,
        enablejsapi: 1,
        iv_load_policy: 3,
        modestbranding: 1
      }
    }

    return (
      <div className="App" >

        <div className="vid" >
          <YouTube
            videoId='lpMESlFzTx0'
            className="youtubePlayerVidep"
            containerClassName='youtubePlayerContainer'
            opts={youTubeOptions}
            onReady={this._onReady}
            onPlay={() => this.setState({isPlaying: true, compactLogo: true})}
            onPause={() => this.setState({isPlaying: false})}
            onEnd={() => this.setState({isPlaying: false, compactLogo: false})}
          />
        </div>
        <Header
          onVolumeChange={this.handleVolume}
          onTogglePlay={this.togglePlay}
          onToggleMute={this.toggleMute}
          volume={this.state.volume}
          playButtonState={this.state.isPlaying ? pauseButton : playButton}
          muteButtonToggle={this.state.muteButtonToggle}
        />
        <div className="App-header" onClick={() => this.state.player && this.state.player.playVideo()}>
          <div className={this.state.compactLogo ? 'AppText AppText--compact' : 'AppText'}>
            <div className="callToAction" aria-hidden={this.state.compactLogo}>LISTEN TO</div>
            <img src={stargasmLogo} className="App-logo" alt="Stargasm" />
          </div>
        </div>
        <Particles
          height="100vh"
          width="100vw"
          params={
            particleConfig
          }
          style={
            {
              position: 'fixed',
              top: '0px',
              margin: '0',
              padding: '0',
              zIndex: '-1',
            }

          }
        /> </div>
    );
  }
}

export default App;
