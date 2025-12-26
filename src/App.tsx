import WebAR from './components/WebAR';

function App() {
  const handleTargetFound = () => {
    console.log('Target detected - video should play');
  };

  const handleTargetLost = () => {
    console.log('Target lost - video should pause');
  };

  return (
    <div className="w-full h-screen overflow-hidden">
      <WebAR
        onTargetFound={handleTargetFound}
        onTargetLost={handleTargetLost}
      />
    </div>
  );
}

export default App;
